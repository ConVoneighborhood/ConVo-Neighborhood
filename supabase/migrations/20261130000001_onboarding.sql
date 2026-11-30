-- CVN Residents Onboarding module
-- Supabase / Postgres migration. Safe to run once on a fresh project or on top of the portal's auth setup.

-- ---------------------------------------------------------------------------
-- 0. Profiles (created only if the portal has not made it yet)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  professional_name text,
  account_type text not null default 'resident',   -- resident | job_seeker | neighbor | kinfolk | admin_assistant | c_suite | board | part_owner | owner | admin | mentor | supervisor
  primary_position text,
  supervisor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists supervisor_id uuid references public.profiles (id);
alter table public.profiles add column if not exists account_type text not null default 'resident';
alter table public.profiles enable row level security;

-- Staff = anyone who can grade, sign off and see everyone's progress.
create or replace function public.onb_is_staff(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid
      and p.account_type in ('owner', 'part_owner', 'admin', 'c_suite', 'board', 'mentor', 'supervisor')
  );
$$;

-- A mentor/supervisor may also be scoped to the people they supervise.
create or replace function public.onb_can_manage(target uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.onb_is_staff(uid)
      or exists (select 1 from public.profiles p where p.id = target and p.supervisor_id = uid);
$$;

-- Residents see their own profile; staff and supervisors see the people they manage.
-- (If the portal already has its own profiles policies, keep them; this one only adds read access.)
drop policy if exists onb_profiles_read on public.profiles;
create policy onb_profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.onb_can_manage(id));

-- ---------------------------------------------------------------------------
-- 1. Content tables
-- ---------------------------------------------------------------------------
create table if not exists public.onboarding_stages (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  description text,
  position int not null,
  requires_signoff boolean not null default true
);

create table if not exists public.onboarding_tests (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  stage_id uuid references public.onboarding_stages (id) on delete cascade,  -- null for supervisor review forms
  kind text not null check (kind in ('test', 'reflection', 'profile', 'supervisor_review')),
  title text not null,
  description text,
  duration_minutes int,
  graded boolean not null default true,
  pass_percent int check (pass_percent between 0 and 100),
  position int not null default 0,
  max_attempts_before_mentor int not null default 3,
  retake_wait_hours int not null default 24,
  google_form_id text,          -- legacy Google Form this test came from
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.onboarding_items (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.onboarding_tests (id) on delete cascade,
  position int not null,
  kind text not null check (kind in ('section', 'video', 'multiple_choice', 'checkboxes', 'short_text', 'paragraph', 'scale', 'date')),
  prompt text not null,
  help text,
  required boolean not null default true,
  points int not null default 0,
  options jsonb,               -- array of choice strings, or {min,max,min_label,max_label} for scale
  media jsonb,                 -- {"youtube_id": "..."}
  feedback text,               -- shown after grading when the answer is wrong
  unique (test_id, position)
);

-- Answer keys live in their own table so Residents can never read them.
create table if not exists public.onboarding_item_keys (
  item_id uuid primary key references public.onboarding_items (id) on delete cascade,
  correct jsonb not null       -- {"correct":[indexes]} or {"accepted":["text", ...]}
);

-- ---------------------------------------------------------------------------
-- 2. Progress tables
-- ---------------------------------------------------------------------------
create table if not exists public.onboarding_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.onboarding_tests (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  attempt_no int not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'graded')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  graded_at timestamptz,
  graded_by uuid references public.profiles (id),
  auto_points int not null default 0,
  manual_points int not null default 0,
  max_points int not null default 0,
  percent numeric(5,2),
  passed boolean,
  mentor_note text,
  unique (test_id, user_id, attempt_no)
);

create table if not exists public.onboarding_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.onboarding_attempts (id) on delete cascade,
  item_id uuid not null references public.onboarding_items (id) on delete cascade,
  value jsonb,                 -- string, number, or array of choice indexes
  is_correct boolean,
  points_awarded int,
  grader_comment text,
  unique (attempt_id, item_id)
);

create table if not exists public.onboarding_stage_signoffs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  stage_id uuid not null references public.onboarding_stages (id) on delete cascade,
  signed_by uuid not null references public.profiles (id),
  signed_at timestamptz not null default now(),
  notes text,
  primary key (user_id, stage_id)
);

create index if not exists onboarding_attempts_user_idx on public.onboarding_attempts (user_id, test_id);
create index if not exists onboarding_answers_attempt_idx on public.onboarding_answers (attempt_id);

-- ---------------------------------------------------------------------------
-- 3. Row level security
-- ---------------------------------------------------------------------------
alter table public.onboarding_stages enable row level security;
alter table public.onboarding_tests enable row level security;
alter table public.onboarding_items enable row level security;
alter table public.onboarding_item_keys enable row level security;
alter table public.onboarding_attempts enable row level security;
alter table public.onboarding_answers enable row level security;
alter table public.onboarding_stage_signoffs enable row level security;

drop policy if exists onb_stages_read on public.onboarding_stages;
create policy onb_stages_read on public.onboarding_stages for select to authenticated using (true);
drop policy if exists onb_stages_write on public.onboarding_stages;
create policy onb_stages_write on public.onboarding_stages for all to authenticated using (public.onb_is_staff()) with check (public.onb_is_staff());

drop policy if exists onb_tests_read on public.onboarding_tests;
create policy onb_tests_read on public.onboarding_tests for select to authenticated
  using (is_active and (kind <> 'supervisor_review' or public.onb_is_staff() or exists (select 1 from public.profiles p where p.supervisor_id = auth.uid())));
drop policy if exists onb_tests_write on public.onboarding_tests;
create policy onb_tests_write on public.onboarding_tests for all to authenticated using (public.onb_is_staff()) with check (public.onb_is_staff());

drop policy if exists onb_items_read on public.onboarding_items;
create policy onb_items_read on public.onboarding_items for select to authenticated
  using (exists (select 1 from public.onboarding_tests t where t.id = test_id));   -- inherits test visibility
drop policy if exists onb_items_write on public.onboarding_items;
create policy onb_items_write on public.onboarding_items for all to authenticated using (public.onb_is_staff()) with check (public.onb_is_staff());

drop policy if exists onb_keys_staff on public.onboarding_item_keys;
create policy onb_keys_staff on public.onboarding_item_keys for all to authenticated using (public.onb_is_staff()) with check (public.onb_is_staff());

drop policy if exists onb_attempts_read on public.onboarding_attempts;
create policy onb_attempts_read on public.onboarding_attempts for select to authenticated
  using (user_id = auth.uid() or public.onb_can_manage(user_id));
-- Inserts/updates go through the functions below (security definer), so no direct write policy for Residents.
drop policy if exists onb_attempts_staff on public.onboarding_attempts;
create policy onb_attempts_staff on public.onboarding_attempts for update to authenticated
  using (public.onb_can_manage(user_id)) with check (public.onb_can_manage(user_id));

drop policy if exists onb_answers_read on public.onboarding_answers;
create policy onb_answers_read on public.onboarding_answers for select to authenticated
  using (exists (select 1 from public.onboarding_attempts a where a.id = attempt_id and (a.user_id = auth.uid() or public.onb_can_manage(a.user_id))));

drop policy if exists onb_signoffs_read on public.onboarding_stage_signoffs;
create policy onb_signoffs_read on public.onboarding_stage_signoffs for select to authenticated
  using (user_id = auth.uid() or public.onb_can_manage(user_id));

-- ---------------------------------------------------------------------------
-- 4. Logic
-- ---------------------------------------------------------------------------

-- Has the user passed (or completed, for ungraded items) a test?
create or replace function public.onb_test_done(p_user uuid, p_test uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.onboarding_attempts a join public.onboarding_tests t on t.id = a.test_id
    where a.user_id = p_user and a.test_id = p_test
      and ((t.graded and a.status = 'graded' and a.passed) or (not t.graded and a.status in ('submitted', 'graded')))
  );
$$;

-- A stage is complete when every active test in it is done and (if required) a mentor signed off.
create or replace function public.onb_stage_complete(p_user uuid, p_stage uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
           select 1 from public.onboarding_tests t
           where t.stage_id = p_stage and t.is_active and not public.onb_test_done(p_user, t.id))
     and (not (select requires_signoff from public.onboarding_stages where id = p_stage)
          or exists (select 1 from public.onboarding_stage_signoffs s where s.user_id = p_user and s.stage_id = p_stage));
$$;

-- Stages unlock in order: stage N opens when every earlier stage is complete.
create or replace function public.onb_stage_unlocked(p_user uuid, p_stage uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.onboarding_stages prev
    where prev.position < (select position from public.onboarding_stages where id = p_stage)
      and not public.onb_stage_complete(p_user, prev.id)
  );
$$;

create or replace function public.onb_start_attempt(p_test uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_test public.onboarding_tests;
  v_last public.onboarding_attempts;
  v_count int;
  v_id uuid;
begin
  if v_user is null then raise exception 'Not signed in'; end if;
  select * into v_test from public.onboarding_tests where id = p_test and is_active;
  if not found then raise exception 'Test not found'; end if;
  if v_test.kind = 'supervisor_review' then raise exception 'Supervisor reviews are submitted with onb_submit_review'; end if;
  if v_test.stage_id is not null and not public.onb_stage_unlocked(v_user, v_test.stage_id) then
    raise exception 'Finish the earlier onboarding stages first';
  end if;

  -- Reuse an open attempt
  select * into v_last from public.onboarding_attempts
   where user_id = v_user and test_id = p_test and status = 'in_progress' order by attempt_no desc limit 1;
  if found then return v_last.id; end if;

  if public.onb_test_done(v_user, p_test) then raise exception 'You already passed this test'; end if;

  select count(*) into v_count from public.onboarding_attempts where user_id = v_user and test_id = p_test;
  select * into v_last from public.onboarding_attempts
   where user_id = v_user and test_id = p_test order by attempt_no desc limit 1;
  if found then
    if v_last.status = 'submitted' then raise exception 'Your last attempt is waiting for your mentor to grade it'; end if;
    if v_last.submitted_at > now() - make_interval(hours => v_test.retake_wait_hours) then
      raise exception 'You can retake this test after %', v_last.submitted_at + make_interval(hours => v_test.retake_wait_hours);
    end if;
    if v_count >= v_test.max_attempts_before_mentor and v_last.mentor_note is null then
      raise exception 'Please meet with your mentor before your next attempt';
    end if;
  end if;

  insert into public.onboarding_attempts (test_id, user_id, attempt_no) values (p_test, v_user, v_count + 1) returning id into v_id;
  return v_id;
end $$;

-- Recalculate totals; an attempt is graded once no gradable answer is waiting for a person.
create or replace function public.onb_recalc(p_attempt uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_test public.onboarding_tests;
  v_auto int; v_manual int; v_max int; v_pending int;
begin
  select t.* into v_test from public.onboarding_tests t join public.onboarding_attempts a on a.test_id = t.id where a.id = p_attempt;
  select coalesce(sum(i.points), 0) into v_max from public.onboarding_items i where i.test_id = v_test.id and i.points > 0;
  select coalesce(sum(ans.points_awarded) filter (where k.item_id is not null), 0),
         coalesce(sum(ans.points_awarded) filter (where k.item_id is null), 0),
         count(*) filter (where i.points > 0 and ans.points_awarded is null)
    into v_auto, v_manual, v_pending
    from public.onboarding_answers ans
    join public.onboarding_items i on i.id = ans.item_id
    left join public.onboarding_item_keys k on k.item_id = i.id
   where ans.attempt_id = p_attempt;
  -- unanswered gradable items count as pending too
  v_pending := v_pending + (select count(*) from public.onboarding_items i
                             where i.test_id = v_test.id and i.points > 0
                               and not exists (select 1 from public.onboarding_answers a2 where a2.attempt_id = p_attempt and a2.item_id = i.id));
  update public.onboarding_attempts set
    auto_points = v_auto, manual_points = v_manual, max_points = v_max,
    percent = case when v_max > 0 then round(100.0 * (v_auto + v_manual) / v_max, 2) end,
    status = case when v_pending = 0 or not v_test.graded then 'graded' else 'submitted' end,
    graded_at = case when v_pending = 0 or not v_test.graded then now() end,
    passed = case when not v_test.graded then true
                  when v_pending = 0 then (v_max = 0 or 100.0 * (v_auto + v_manual) / v_max >= coalesce(v_test.pass_percent, 80)) end
  where id = p_attempt;
end $$;

-- p_answers: {"<item uuid>": <value>, ...}; choices are 0-based indexes (int for multiple choice, int[] for checkboxes)
create or replace function public.onb_submit_attempt(p_attempt uuid, p_answers jsonb)
returns public.onboarding_attempts language plpgsql security definer set search_path = public as $$
declare
  v_att public.onboarding_attempts;
  r record;
  v_val jsonb; v_ok boolean; v_pts int;
begin
  select * into v_att from public.onboarding_attempts where id = p_attempt for update;
  if not found or v_att.user_id <> auth.uid() then raise exception 'Attempt not found'; end if;
  if v_att.status <> 'in_progress' then raise exception 'This attempt was already submitted'; end if;

  for r in select i.*, k.correct as key from public.onboarding_items i
           left join public.onboarding_item_keys k on k.item_id = i.id
           where i.test_id = v_att.test_id and i.kind not in ('section', 'video') loop
    v_val := p_answers -> r.id::text;
    if r.required and (v_val is null or v_val = 'null'::jsonb or v_val = '""'::jsonb or v_val = '[]'::jsonb) then
      raise exception 'Please answer: %', r.prompt;
    end if;
    v_ok := null; v_pts := null;
    if r.key is not null and v_val is not null then
      if r.kind = 'multiple_choice' then
        v_ok := (r.key -> 'correct') @> jsonb_build_array(v_val) and jsonb_array_length(r.key -> 'correct') = 1;
      elsif r.kind = 'checkboxes' then
        v_ok := (r.key -> 'correct') @> v_val and v_val @> (r.key -> 'correct');
      elsif r.kind = 'short_text' then
        v_ok := exists (select 1 from jsonb_array_elements_text(r.key -> 'accepted') a
                        where lower(regexp_replace(trim(a), '[^a-z0-9]+', '', 'gi')) = lower(regexp_replace(trim(v_val #>> '{}'), '[^a-z0-9]+', '', 'gi')));
      end if;
      v_pts := case when v_ok then r.points else 0 end;
    elsif r.points = 0 then
      v_pts := 0;   -- ungraded question
    end if;
    insert into public.onboarding_answers (attempt_id, item_id, value, is_correct, points_awarded)
    values (p_attempt, r.id, v_val, v_ok, v_pts);
  end loop;

  update public.onboarding_attempts set submitted_at = now() where id = p_attempt;
  perform public.onb_recalc(p_attempt);
  select * into v_att from public.onboarding_attempts where id = p_attempt;
  return v_att;
end $$;

-- Mentor grades a written answer
create or replace function public.onb_grade_answer(p_answer uuid, p_points int, p_comment text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_attempt uuid; v_user uuid; v_max int;
begin
  select a.id, a.user_id, i.points into v_attempt, v_user, v_max
    from public.onboarding_answers ans
    join public.onboarding_attempts a on a.id = ans.attempt_id
    join public.onboarding_items i on i.id = ans.item_id
   where ans.id = p_answer;
  if v_attempt is null then raise exception 'Answer not found'; end if;
  if not public.onb_can_manage(v_user) then raise exception 'Not allowed'; end if;
  if v_user = auth.uid() then raise exception 'You cannot grade your own work'; end if;
  if p_points < 0 or p_points > v_max then raise exception 'Points must be between 0 and %', v_max; end if;
  update public.onboarding_answers set points_awarded = p_points, grader_comment = p_comment where id = p_answer;
  update public.onboarding_attempts set graded_by = auth.uid() where id = v_attempt;
  perform public.onb_recalc(v_attempt);
end $$;

create or replace function public.onb_sign_off_stage(p_user uuid, p_stage uuid, p_notes text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.onb_can_manage(p_user) or p_user = auth.uid() then raise exception 'Not allowed'; end if;
  if exists (select 1 from public.onboarding_tests t where t.stage_id = p_stage and t.is_active and not public.onb_test_done(p_user, t.id)) then
    raise exception 'This Resident has not finished every test in this stage';
  end if;
  insert into public.onboarding_stage_signoffs (user_id, stage_id, signed_by, notes)
  values (p_user, p_stage, auth.uid(), p_notes)
  on conflict (user_id, stage_id) do update set signed_by = excluded.signed_by, signed_at = now(), notes = excluded.notes;
end $$;

-- Mentor clears the "meet your mentor" lock after 3 failed attempts
create or replace function public.onb_mentor_note(p_attempt uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  select user_id into v_user from public.onboarding_attempts where id = p_attempt;
  if not public.onb_can_manage(v_user) then raise exception 'Not allowed'; end if;
  update public.onboarding_attempts set mentor_note = p_note where id = p_attempt;
end $$;

-- Supervisor review forms (Job Seeker Consultant feedback, Interviewer/Supervisor/Auditor feedback)
create table if not exists public.onboarding_reviews (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.onboarding_tests (id),
  reviewer_id uuid not null references public.profiles (id),
  supervisee_id uuid not null references public.profiles (id),
  answers jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.onboarding_reviews enable row level security;
drop policy if exists onb_reviews_read on public.onboarding_reviews;
create policy onb_reviews_read on public.onboarding_reviews for select to authenticated
  using (reviewer_id = auth.uid() or supervisee_id = auth.uid() or public.onb_is_staff());

create or replace function public.onb_submit_review(p_test uuid, p_supervisee uuid, p_answers jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.onb_can_manage(p_supervisee) or p_supervisee = auth.uid() then raise exception 'Not allowed'; end if;
  if not exists (select 1 from public.onboarding_tests where id = p_test and kind = 'supervisor_review') then raise exception 'Not a review form'; end if;
  insert into public.onboarding_reviews (test_id, reviewer_id, supervisee_id, answers) values (p_test, auth.uid(), p_supervisee, p_answers) returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Progress view for dashboards (Resident sees own row; staff see everyone via RLS on base tables)
-- ---------------------------------------------------------------------------
create or replace view public.onboarding_progress with (security_invoker = true) as
select p.id as user_id, p.professional_name, s.id as stage_id, s.slug as stage_slug, s.title as stage_title, s.position as stage_position,
       count(t.id) as tests_total,
       count(t.id) filter (where public.onb_test_done(p.id, t.id)) as tests_done,
       public.onb_stage_unlocked(p.id, s.id) as unlocked,
       public.onb_stage_complete(p.id, s.id) as complete,
       (select count(*) from public.onboarding_attempts a join public.onboarding_tests t2 on t2.id = a.test_id
         where a.user_id = p.id and t2.stage_id = s.id and a.status = 'submitted') as awaiting_grading
from public.profiles p
cross join public.onboarding_stages s
left join public.onboarding_tests t on t.stage_id = s.id and t.is_active
where p.account_type = 'resident' or p.id = auth.uid()
group by p.id, p.professional_name, s.id, s.slug, s.title, s.position;

grant execute on function public.onb_start_attempt(uuid), public.onb_submit_attempt(uuid, jsonb), public.onb_grade_answer(uuid, int, text),
  public.onb_sign_off_stage(uuid, uuid, text), public.onb_mentor_note(uuid, text), public.onb_submit_review(uuid, uuid, jsonb) to authenticated;
revoke execute on function public.onb_recalc(uuid) from public, anon, authenticated;
