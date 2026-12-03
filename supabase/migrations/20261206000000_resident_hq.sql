-- Resident workstation (Hero headquarters) + SE Training Hub core.
-- Mirrors System Setup → SE Hub - Roster, Chapters, Assignments, Coursework, Check-ins, Mentor Alerts, Toolkit.
-- Mentor = profiles.supervisor_id (same mentor who grades onboarding). Upline = se_roster.upline_id.

-- 1. Chapters (comic issues) --------------------------------------------------------
create table if not exists public.se_chapters (
  num int primary key,
  title text not null,
  skill text not null,
  hero_level text not null,
  tools text,
  proof text not null,
  badge text not null
);
insert into public.se_chapters (num, title, skill, hero_level, tools, proof, badge) values
 (1, 'Origin Story', 'Git and GitHub basics', 'Rookie', 'GitHub, Coursera, Claude', 'Commit, branch and open a pull request', 'Spark'),
 (2, 'First Flight', 'Deploying a site', 'Rookie', 'Vercel, Claude Code', 'A live preview site on Vercel', 'Launch'),
 (3, 'Claim the City', 'Domains and DNS', 'Sidekick', 'Hostinger, Vercel', 'A firm subdomain pointed at a Vercel project', 'Map'),
 (4, 'The Neighborhood Ledger', 'CRM and client management', 'Sidekick', 'CVN Portal, Google Sheets', 'A client record and pipeline set up in the CVN Portal', 'Ledger'),
 (5, 'Power Grid', 'Databases and logins', 'Hero', 'Supabase, Stripe, Claude Code', 'A working login that saves user data', 'Grid'),
 (6, 'Shield Protocol', 'DevOps: testing, monitoring, backups, security', 'Hero', 'GitHub Actions, Vercel', 'An automated test and deploy pipeline', 'Shield'),
 (7, 'Team-Up Issue', 'Peer projects and package development', 'Elite', 'Shared repo, Google Meet transcripts', 'A feature shipped with a peer, transcript filed', 'Alliance'),
 (8, 'The Mentor Returns', 'Mentoring the next SE', 'Executive SE', 'All chapters', 'Guides a new SE through Chapter 3', 'Legacy')
on conflict (num) do update set title = excluded.title, skill = excluded.skill, hero_level = excluded.hero_level,
  tools = excluded.tools, proof = excluded.proof, badge = excluded.badge;
alter table public.se_chapters enable row level security;
drop policy if exists chapters_read on public.se_chapters;
create policy chapters_read on public.se_chapters for select to authenticated using (true);

-- 2. Roster ----------------------------------------------------------------------------
create sequence if not exists public.se_no_seq;
create table if not exists public.se_roster (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  se_no text unique not null default ('SE-' || lpad(nextval('public.se_no_seq')::text, 3, '0')),
  role_track text,
  se_type text not null default 'Contractor (Resident)',
  upline_id uuid references public.profiles (id) on delete set null,
  start_date date not null default current_date,
  training_ends date,
  current_chapter int not null default 1 references public.se_chapters (num),
  approved_to_work boolean not null default false,
  approved_by uuid references public.profiles (id),
  phase text not null default 'training' check (phase in ('training', 'working', 'paused')),
  created_at timestamptz not null default now()
);

create or replace function public.se_can_manage(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_desk() or exists (
    select 1 from public.profiles me where me.id = auth.uid() and me.status = 'approved' and (
      me.account_type = 'c_suite'
      or exists (select 1 from public.profiles p where p.id = p_user and p.supervisor_id = auth.uid())
      or exists (select 1 from public.se_roster r where r.user_id = p_user and r.upline_id = auth.uid())));
$$;
create or replace function public.se_can_see(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (p_user = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'))
      or public.se_can_manage(p_user)
      or exists (select 1 from public.mentorships m where m.mentee_id = p_user and m.mentor_id = auth.uid() and m.active);
$$;

create or replace function public.se_auto_roster()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.account_type = 'resident' then
    insert into public.se_roster (user_id, role_track, training_ends)
    values (new.id, nullif(new.role_category, ''), current_date + interval '4 months') on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists se_auto_roster on public.profiles;
create trigger se_auto_roster after insert or update of account_type on public.profiles for each row execute function public.se_auto_roster();
insert into public.se_roster (user_id, role_track, start_date, training_ends)
select id, nullif(role_category, ''), created_at::date, created_at::date + interval '4 months' from public.profiles where account_type = 'resident'
order by created_at on conflict do nothing;

alter table public.se_roster enable row level security;
drop policy if exists roster_read on public.se_roster;
create policy roster_read on public.se_roster for select to authenticated using (public.se_can_see(user_id));

create or replace function public.se_update_roster(p_user uuid, p_track text, p_upline uuid, p_mentor uuid, p_approved boolean, p_phase text, p_training_ends date)
returns void language plpgsql security definer set search_path = public as $$
declare r public.se_roster; mine text;
begin
  if not public.se_can_manage(p_user) then raise exception 'Not allowed'; end if;
  select * into r from public.se_roster where user_id = p_user;
  select account_type into mine from public.profiles where id = auth.uid();
  if p_approved is distinct from r.approved_to_work and not (public.cvn_is_desk() or mine = 'c_suite') then
    raise exception 'Only the desk or C-Suite can approve an SE to work';
  end if;
  update public.se_roster set role_track = nullif(trim(p_track), ''),
    upline_id = case when public.cvn_is_desk() or mine = 'c_suite' then p_upline else upline_id end,
    approved_to_work = p_approved, approved_by = case when p_approved and not r.approved_to_work then auth.uid() else approved_by end,
    phase = case when p_approved and not r.approved_to_work then 'working' else coalesce(p_phase, phase) end,
    training_ends = coalesce(p_training_ends, training_ends)
  where user_id = p_user;
  if public.cvn_is_desk() and p_mentor is distinct from (select supervisor_id from public.profiles where id = p_user) then
    perform set_config('cvn.trusted', 'on', true);
    update public.profiles set supervisor_id = p_mentor where id = p_user;
    perform set_config('cvn.trusted', 'off', true);
    if p_mentor is not null then
      insert into public.notifications (user_id, kind, title, link)
      select p_mentor, 'se', 'New SE assigned to you: ' || coalesce(professional_name, email), '/hq/' || p_user from public.profiles where id = p_user;
    end if;
  end if;
  if p_approved and not r.approved_to_work then
    insert into public.notifications (user_id, kind, title, body, link)
    values (p_user, 'se', '🦸 You are approved to work!', 'Training complete. Welcome to the working phase.', '/hq');
  end if;
end $$;

-- 3. Chapter progress + badges ------------------------------------------------------------
create table if not exists public.se_chapter_progress (
  user_id uuid references public.se_roster (user_id) on delete cascade,
  chapter int references public.se_chapters (num),
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'passed', 'redo')),
  proof_url text check (proof_url is null or proof_url ~* '^https://'),
  proof_note text,
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  feedback text,
  primary key (user_id, chapter)
);
alter table public.se_chapter_progress enable row level security;
drop policy if exists progress_read on public.se_chapter_progress;
create policy progress_read on public.se_chapter_progress for select to authenticated using (public.se_can_see(user_id));

create or replace function public.se_submit_proof(p_chapter int, p_url text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.se_roster; mentor uuid; who text; t text;
begin
  select * into r from public.se_roster where user_id = auth.uid();
  if r.user_id is null or not public.se_can_see(auth.uid()) then raise exception 'Only Residents can submit chapter proof'; end if;
  if p_chapter > r.current_chapter then raise exception 'Finish chapter % first', r.current_chapter; end if;
  if coalesce(trim(p_url), '') = '' or p_url !~* '^https://' then raise exception 'Add a https:// link to your proof (repo, pull request, live site…)'; end if;
  insert into public.se_chapter_progress (user_id, chapter, status, proof_url, proof_note, submitted_at)
  values (auth.uid(), p_chapter, 'submitted', trim(p_url), nullif(trim(p_note), ''), now())
  on conflict (user_id, chapter) do update set status = case when se_chapter_progress.status = 'passed' then 'passed' else 'submitted' end,
    proof_url = excluded.proof_url, proof_note = excluded.proof_note, submitted_at = now();
  select supervisor_id, coalesce(professional_name, email) into mentor, who from public.profiles where id = auth.uid();
  select title into t from public.se_chapters where num = p_chapter;
  if mentor is not null then
    insert into public.notifications (user_id, kind, title, body, link) values (mentor, 'se', who || ' submitted proof for Chapter ' || p_chapter || ': ' || t, p_url, '/hq/' || auth.uid());
  else
    perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'se', who || ' submitted Chapter ' || p_chapter || ' proof (no mentor yet)', p_url, '/hq/' || auth.uid());
  end if;
end $$;

create or replace function public.se_review_proof(p_user uuid, p_chapter int, p_pass boolean, p_feedback text)
returns void language plpgsql security definer set search_path = public as $$
declare b text; t text;
begin
  if not public.se_can_manage(p_user) then raise exception 'Not allowed'; end if;
  update public.se_chapter_progress set status = case when p_pass then 'passed' else 'redo' end, reviewed_by = auth.uid(), reviewed_at = now(),
    feedback = nullif(trim(p_feedback), '')
  where user_id = p_user and chapter = p_chapter and status in ('submitted', 'redo', 'passed');
  if not found then raise exception 'Nothing submitted for that chapter'; end if;
  select badge, title into b, t from public.se_chapters where num = p_chapter;
  if p_pass then
    update public.se_roster set current_chapter = least(8, greatest(current_chapter, p_chapter + 1)) where user_id = p_user;
    insert into public.notifications (user_id, kind, title, body, link)
    values (p_user, 'badge', '🏅 Badge unlocked: ' || b, 'Chapter ' || p_chapter || ' · ' || t || ' complete.' || coalesce(' ' || trim(p_feedback), ''), '/hq#chapters');
  else
    insert into public.notifications (user_id, kind, title, body, link)
    values (p_user, 'se', 'Chapter ' || p_chapter || ' needs another pass', p_feedback, '/hq#chapters');
  end if;
end $$;

-- 4. Task board (Assignments) ---------------------------------------------------------------
create sequence if not exists public.se_task_no_seq;
create table if not exists public.se_tasks (
  id uuid primary key default gen_random_uuid(),
  task_no text unique not null default ('A-' || lpad(nextval('public.se_task_no_seq')::text, 3, '0')),
  user_id uuid not null references public.se_roster (user_id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  project_label text,
  title text not null check (length(trim(title)) > 0),
  detail text,
  assigned_by uuid references public.profiles (id) default auth.uid(),
  due_date date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'todo' check (status in ('todo', 'doing', 'review', 'done')),
  completed_on date,
  kind text not null default 'assignment' check (kind in ('assignment', 'coursework', 'personal')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists se_tasks_user_idx on public.se_tasks (user_id, status);
alter table public.se_tasks enable row level security;
drop policy if exists tasks_read on public.se_tasks;
create policy tasks_read on public.se_tasks for select to authenticated using (public.se_can_see(user_id));
-- Residents add personal tasks and move their own; managers assign and edit anything.
drop policy if exists tasks_add on public.se_tasks;
create policy tasks_add on public.se_tasks for insert to authenticated with check (
  public.se_can_manage(user_id) or (user_id = auth.uid() and public.se_can_see(user_id) and kind = 'personal'));
drop policy if exists tasks_edit on public.se_tasks;
create policy tasks_edit on public.se_tasks for update to authenticated
  using ((user_id = auth.uid() and public.se_can_see(user_id)) or public.se_can_manage(user_id))
  with check ((user_id = auth.uid() and public.se_can_see(user_id)) or public.se_can_manage(user_id));
drop policy if exists tasks_remove on public.se_tasks;
create policy tasks_remove on public.se_tasks for delete to authenticated using (public.se_can_manage(user_id) or (user_id = auth.uid() and kind = 'personal'));

create or replace function public.se_task_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text;
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and not public.se_can_manage(new.user_id) and old.kind <> 'personal' then
    -- Residents can only move the status of assigned work.
    new.title := old.title; new.detail := old.detail; new.due_date := old.due_date; new.priority := old.priority;
    new.project_id := old.project_id; new.project_label := old.project_label; new.assigned_by := old.assigned_by; new.kind := old.kind;
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then new.completed_on := current_date; end if;
  if new.status <> 'done' then new.completed_on := null; end if;
  if tg_op = 'INSERT' and new.assigned_by is distinct from new.user_id then
    select coalesce(professional_name, email) into who from public.profiles where id = new.assigned_by;
    insert into public.notifications (user_id, kind, title, body, link)
    values (new.user_id, 'task', 'New task from ' || coalesce(who, 'the firm') || ': ' || new.title,
      case when new.due_date is not null then 'Due ' || to_char(new.due_date, 'Mon DD') end, '/hq#tasks');
  end if;
  if tg_op = 'UPDATE' and new.status = 'review' and old.status <> 'review' and new.assigned_by is distinct from new.user_id and new.assigned_by is not null then
    select coalesce(professional_name, email) into who from public.profiles where id = new.user_id;
    insert into public.notifications (user_id, kind, title, link) values (new.assigned_by, 'task', who || ' is ready for review: ' || new.title, '/hq/' || new.user_id || '#tasks');
  end if;
  return new;
end $$;
drop trigger if exists se_task_guard on public.se_tasks;
create trigger se_task_guard before insert or update on public.se_tasks for each row execute function public.se_task_guard();

-- 5. Coursework -----------------------------------------------------------------------------
create table if not exists public.se_coursework (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.se_roster (user_id) on delete cascade,
  course text not null,
  provider text,
  url text check (url is null or url ~* '^https://'),
  chapter int references public.se_chapters (num),
  start_date date default current_date,
  target_date date,
  percent int not null default 0 check (percent between 0 and 100),
  hours numeric(6, 1) not null default 0,
  status text not null default 'in_progress' check (status in ('planned', 'in_progress', 'done', 'paused')),
  approved boolean not null default false,
  notes text,
  updated_at timestamptz not null default now()
);
alter table public.se_coursework enable row level security;
drop policy if exists coursework_all on public.se_coursework;
drop policy if exists coursework_read on public.se_coursework;
create policy coursework_read on public.se_coursework for select to authenticated using (public.se_can_see(user_id));
drop policy if exists coursework_write on public.se_coursework;
create policy coursework_write on public.se_coursework for all to authenticated
  using ((user_id = auth.uid() and public.se_can_see(user_id)) or public.se_can_manage(user_id))
  with check ((user_id = auth.uid() and public.se_can_see(user_id)) or public.se_can_manage(user_id));

-- 6. Weekly check-ins + balance + mentor alerts ------------------------------------------------
create table if not exists public.se_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.se_roster (user_id) on delete cascade,
  week_of date not null,
  coursework_hours numeric(5, 1) not null default 0 check (coursework_hours >= 0),
  assignment_hours numeric(5, 1) not null default 0 check (assignment_hours >= 0),
  deadlines_missed int not null default 0,
  needs_help boolean not null default false,
  confidence int check (confidence between 1 and 5),
  claude_sessions int not null default 0,
  wins text,
  blockers text,
  coursework_share numeric(5, 2),
  balance_status text,
  recommended_action text,
  escalation text,
  mentor_note text,
  created_at timestamptz not null default now(),
  unique (user_id, week_of)
);
alter table public.se_checkins enable row level security;
drop policy if exists checkins_read on public.se_checkins;
create policy checkins_read on public.se_checkins for select to authenticated using (public.se_can_see(user_id));

create or replace function public.se_week(d date) returns date language sql immutable as $$ select (d - ((extract(isodow from d)::int) - 1))::date $$;

create or replace function public.se_checkin(p_cw numeric, p_as numeric, p_help boolean, p_conf int, p_claude int, p_wins text, p_blockers text)
returns public.se_checkins language plpgsql security definer set search_path = public as $$
declare r public.se_roster; c public.se_checkins; wk date := public.se_week(current_date); missed int; share numeric; st text; act text; esc text;
  prev text; mentor uuid; up uuid; who text;
begin
  select * into r from public.se_roster where user_id = auth.uid();
  if r.user_id is null or not public.se_can_see(auth.uid()) then raise exception 'Only Residents check in'; end if;
  select count(*) into missed from public.se_tasks where user_id = auth.uid() and status <> 'done' and due_date < current_date and due_date >= wk - 7;
  share := case when coalesce(p_cw, 0) + coalesce(p_as, 0) > 0 then round(100 * p_cw / (p_cw + p_as), 0) else 0 end;
  if missed > 0 then st := 'Deadline Risk'; act := 'Plan the overdue work with your mentor this week';
  elsif p_help or coalesce(p_conf, 3) <= 2 then st := 'Needs Support'; act := 'Book time with your mentor and use the Claude mentor on the stuck topic';
  elsif r.phase = 'training' and share < 40 then st := 'Boost Coursework'; act := 'Shift hours from assignments to training until the share recovers';
  elsif r.phase = 'training' and share > 85 and p_as + p_cw > 0 then st := 'Boost Practice'; act := 'Pair coursework with a hands-on task this week';
  elsif coalesce(p_cw, 0) + coalesce(p_as, 0) = 0 then st := 'No Hours Logged'; act := 'Talk to your mentor about your schedule';
  else st := 'Balanced'; act := 'Keep going'; end if;
  select balance_status into prev from public.se_checkins where user_id = auth.uid() and week_of = wk - 7;
  esc := case when st = 'Balanced' then null when prev is not null and prev <> 'Balanced' then 'Upline Escalation' else 'Mentor Handles' end;
  insert into public.se_checkins (user_id, week_of, coursework_hours, assignment_hours, deadlines_missed, needs_help, confidence, claude_sessions, wins, blockers,
    coursework_share, balance_status, recommended_action, escalation)
  values (auth.uid(), wk, coalesce(p_cw, 0), coalesce(p_as, 0), missed, coalesce(p_help, false), p_conf, coalesce(p_claude, 0), nullif(trim(p_wins), ''), nullif(trim(p_blockers), ''),
    share, st, act, esc)
  on conflict (user_id, week_of) do update set coursework_hours = excluded.coursework_hours, assignment_hours = excluded.assignment_hours,
    deadlines_missed = excluded.deadlines_missed, needs_help = excluded.needs_help, confidence = excluded.confidence, claude_sessions = excluded.claude_sessions,
    wins = excluded.wins, blockers = excluded.blockers, coursework_share = excluded.coursework_share, balance_status = excluded.balance_status,
    recommended_action = excluded.recommended_action, escalation = excluded.escalation
  returning * into c;
  if esc is not null then
    select supervisor_id, coalesce(professional_name, email) into mentor, who from public.profiles where id = auth.uid();
    up := r.upline_id;
    if mentor is not null then
      insert into public.notifications (user_id, kind, title, body, link) values (mentor, 'se_alert', 'Mentor alert · ' || who || ': ' || st, act, '/hq/' || auth.uid());
    end if;
    if esc = 'Upline Escalation' then
      if up is not null then
        insert into public.notifications (user_id, kind, title, body, link) values (up, 'se_alert', 'Upline escalation · ' || who || ': ' || st || ' two weeks running', act, '/hq/' || auth.uid());
      else
        perform public.cvn_notify(array['owner', 'admin_assistant'], 'se_alert', 'Upline escalation · ' || who || ': ' || st || ' two weeks running', act, '/hq/' || auth.uid());
      end if;
    elsif mentor is null then
      perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'se_alert', 'SE alert · ' || who || ': ' || st || ' (no mentor yet)', act, '/hq/' || auth.uid());
    end if;
  end if;
  return c;
end $$;

create or replace function public.se_mentor_note(p_checkin uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare c public.se_checkins;
begin
  select * into c from public.se_checkins where id = p_checkin;
  if c.id is null or not public.se_can_manage(c.user_id) then raise exception 'Not allowed'; end if;
  update public.se_checkins set mentor_note = nullif(trim(p_note), '') where id = p_checkin;
  insert into public.notifications (user_id, kind, title, body, link) values (c.user_id, 'se', 'Your mentor replied to your check-in', left(p_note, 200), '/hq#checkins');
end $$;

-- 7. Roster view for the firm (SE Hub - Roster + Mentor Alerts) -------------------------------------
create or replace function public.se_roster_view()
returns table (user_id uuid, se_no text, name text, member_id text, email text, role_track text, se_type text,
  mentor_id uuid, mentor text, upline_id uuid, upline text, start_date date, training_ends date, current_chapter int, hero_level text, badges bigint,
  coursework_pct int, on_time_rate int, open_tasks bigint, overdue bigint, balance_status text, escalation text, last_checkin date,
  approved_to_work boolean, phase text, onboarding_done bigint, onboarding_total bigint)
language sql stable security definer set search_path = public as $$
  select r.user_id, r.se_no, coalesce(p.professional_name, p.email), p.member_id, case when public.cvn_is_desk() then p.email end,
    r.role_track, r.se_type, p.supervisor_id, coalesce(m.professional_name, m.email), r.upline_id, coalesce(u.professional_name, u.email),
    r.start_date, r.training_ends, r.current_chapter, ch.hero_level,
    (select count(*) from public.se_chapter_progress x where x.user_id = r.user_id and x.status = 'passed'),
    (select round(avg(percent))::int from public.se_coursework w where w.user_id = r.user_id and w.status <> 'paused'),
    (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where t.completed_on <= t.due_date) / count(*))::int end
       from public.se_tasks t where t.user_id = r.user_id and t.status = 'done' and t.due_date is not null),
    (select count(*) from public.se_tasks t where t.user_id = r.user_id and t.status <> 'done'),
    (select count(*) from public.se_tasks t where t.user_id = r.user_id and t.status <> 'done' and t.due_date < current_date),
    lc.balance_status, lc.escalation, lc.week_of,
    r.approved_to_work, r.phase,
    (select count(*) from public.onboarding_tests t where t.is_active and public.onb_test_done(r.user_id, t.id)),
    (select count(*) from public.onboarding_tests t where t.is_active)
  from public.se_roster r join public.profiles p on p.id = r.user_id
  left join public.profiles m on m.id = p.supervisor_id left join public.profiles u on u.id = r.upline_id
  left join public.se_chapters ch on ch.num = r.current_chapter
  left join lateral (select * from public.se_checkins c where c.user_id = r.user_id order by week_of desc limit 1) lc on true
  where public.se_can_see(r.user_id)
  order by r.se_no;
$$;

-- Names around one SE (mentor, upline, assigners), for anyone who can see them.
create or replace function public.se_people(p_user uuid)
returns table (id uuid, name text, account_type text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.account_type from public.profiles p
  where public.se_can_see(p_user) and p.id in (
    select p_user union select supervisor_id from public.profiles where id = p_user
    union select upline_id from public.se_roster where user_id = p_user
    union select assigned_by from public.se_tasks where user_id = p_user
    union select reviewed_by from public.se_chapter_progress where user_id = p_user);
$$;

do $$ declare f text; begin
  foreach f in array array['se_can_manage(uuid)', 'se_can_see(uuid)', 'se_update_roster(uuid, text, uuid, uuid, boolean, text, date)',
    'se_submit_proof(int, text, text)', 'se_review_proof(uuid, int, boolean, text)', 'se_checkin(numeric, numeric, boolean, int, int, text, text)',
    'se_mentor_note(uuid, text)', 'se_roster_view()', 'se_people(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant select on public.se_chapters to authenticated;
grant select, insert, update, delete on public.se_roster, public.se_chapter_progress, public.se_tasks, public.se_coursework, public.se_checkins to authenticated;
grant usage on sequence public.se_no_seq, public.se_task_no_seq to authenticated;

-- Mentors (incl. Kinfolk) can follow a job-seeker mentee's launchpad, read-only.
create or replace function public.car_can_see(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (p_user = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'))
      or public.car_can_manage(p_user)
      or exists (select 1 from public.mentorships m where m.mentee_id = p_user and m.mentor_id = auth.uid() and m.active);
$$;
drop policy if exists goals_all on public.career_goals;
drop policy if exists goals_read on public.career_goals;
create policy goals_read on public.career_goals for select to authenticated using (public.car_can_see(user_id));
drop policy if exists goals_write on public.career_goals;
create policy goals_write on public.career_goals for all to authenticated using ((user_id = auth.uid() and public.car_can_see(user_id)) or public.car_can_manage(user_id)) with check ((user_id = auth.uid() and public.car_can_see(user_id)) or public.car_can_manage(user_id));
drop policy if exists vision_all on public.vision_items;
drop policy if exists vision_read on public.vision_items;
create policy vision_read on public.vision_items for select to authenticated using (public.car_can_see(user_id));
drop policy if exists vision_write on public.vision_items;
create policy vision_write on public.vision_items for all to authenticated using ((user_id = auth.uid() and public.car_can_see(user_id)) or public.car_can_manage(user_id)) with check ((user_id = auth.uid() and public.car_can_see(user_id)) or public.car_can_manage(user_id));
drop policy if exists apps_all on public.job_applications;
drop policy if exists apps_read on public.job_applications;
create policy apps_read on public.job_applications for select to authenticated using (public.car_can_see(user_id));
drop policy if exists apps_write on public.job_applications;
create policy apps_write on public.job_applications for all to authenticated using ((user_id = auth.uid() and public.car_can_see(user_id)) or public.car_can_manage(user_id)) with check ((user_id = auth.uid() and public.car_can_see(user_id)) or public.car_can_manage(user_id));
drop policy if exists career_update on public.career_profiles;
create policy career_update on public.career_profiles for update to authenticated using ((user_id = auth.uid() and public.car_can_see(user_id)) or public.car_can_manage(user_id)) with check ((user_id = auth.uid() and public.car_can_see(user_id)) or public.car_can_manage(user_id));
