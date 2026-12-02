-- Job Seeker Center (Career launchpad): career profile + plan, vision board, coaching sessions, applications.
-- A member owns their career center. The desk and the member's assigned job consultant can manage it.
-- The center stays with the member after they start paying and move to a Neighbor account.

create table if not exists public.career_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  target_role text,
  headline text,
  summary text,
  resume_url text check (resume_url is null or resume_url ~* '^https://'),
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https://'),
  portfolio_url text check (portfolio_url is null or portfolio_url ~* '^https://'),
  work_preference text,
  consultant_id uuid references public.profiles (id) on delete set null,
  stage text not null default 'intake' check (stage in ('intake', 'planning', 'coaching', 'applying', 'interviewing', 'offer', 'placed', 'paused')),
  intake_complete boolean not null default false,
  next_step text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.career_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.career_profiles (user_id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  detail text,
  due_date date,
  done boolean not null default false,
  done_at timestamptz,
  position int not null default 0,
  added_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.vision_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.career_profiles (user_id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'image', 'link', 'quote')),
  title text,
  body text,
  url text check (url is null or url ~* '^https://'),
  color text not null default 'gold',
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.coaching_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.career_profiles (user_id) on delete cascade,
  consultant_id uuid references public.profiles (id) on delete set null,
  topic text not null,
  preferred_times text,
  scheduled_for timestamptz,
  meet_link text check (meet_link is null or meet_link ~* '^https://'),
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'done', 'cancelled')),
  notes text,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.career_profiles (user_id) on delete cascade,
  company text not null,
  role text not null,
  url text check (url is null or url ~* '^https://'),
  location text,
  status text not null default 'saved' check (status in ('saved', 'applied', 'interview', 'offer', 'hired', 'rejected', 'withdrawn')),
  applied_on date,
  next_action text,
  next_action_date date,
  notes text,
  added_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists job_applications_user_idx on public.job_applications (user_id);

-- Access helpers ---------------------------------------------------------------
create or replace function public.car_can_manage(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_desk() or exists (
    select 1 from public.career_profiles c join public.profiles me on me.id = auth.uid()
    where c.user_id = p_user and c.consultant_id = auth.uid() and me.status = 'approved');
$$;
create or replace function public.car_can_see(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (p_user = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'))
      or public.car_can_manage(p_user);
$$;

-- Members cannot change who their consultant is, their stage or the intake flag; staff can.
create or replace function public.career_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.car_can_manage(new.user_id) then
    new.updated_at := now(); return new;
  end if;
  new.consultant_id := old.consultant_id;
  new.stage := old.stage;
  new.intake_complete := old.intake_complete;
  new.next_step := old.next_step;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists career_guard on public.career_profiles;
create trigger career_guard before update on public.career_profiles for each row execute function public.career_guard();

alter table public.career_profiles enable row level security;
alter table public.career_goals enable row level security;
alter table public.vision_items enable row level security;
alter table public.coaching_sessions enable row level security;
alter table public.job_applications enable row level security;

drop policy if exists career_read on public.career_profiles;
create policy career_read on public.career_profiles for select to authenticated using (public.car_can_see(user_id));
drop policy if exists career_update on public.career_profiles;
create policy career_update on public.career_profiles for update to authenticated using (public.car_can_see(user_id)) with check (public.car_can_see(user_id));

-- Goals, vision items and applications: the member and their managers can do everything.
drop policy if exists goals_all on public.career_goals;
create policy goals_all on public.career_goals for all to authenticated using (public.car_can_see(user_id)) with check (public.car_can_see(user_id));
drop policy if exists vision_all on public.vision_items;
create policy vision_all on public.vision_items for all to authenticated using (public.car_can_see(user_id)) with check (public.car_can_see(user_id));
drop policy if exists apps_all on public.job_applications;
create policy apps_all on public.job_applications for all to authenticated using (public.car_can_see(user_id)) with check (public.car_can_see(user_id));

-- Coaching: read for both sides; changes go through functions.
drop policy if exists coaching_read on public.coaching_sessions;
create policy coaching_read on public.coaching_sessions for select to authenticated using (public.car_can_see(user_id));

-- Open a career center ----------------------------------------------------------
create or replace function public.car_open(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (p_user = auth.uid() or public.cvn_is_desk()) then raise exception 'Not allowed'; end if;
  insert into public.career_profiles (user_id) values (p_user) on conflict do nothing;
end $$;

create or replace function public.career_auto_open()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.account_type = 'job_seeker' then
    insert into public.career_profiles (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists career_auto_open on public.profiles;
create trigger career_auto_open after insert or update of account_type on public.profiles
  for each row execute function public.career_auto_open();
insert into public.career_profiles (user_id) select id from public.profiles where account_type = 'job_seeker' on conflict do nothing;

-- Assign a consultant / move the stage (staff) ------------------------------------
create or replace function public.car_staff_update(p_user uuid, p_consultant uuid, p_stage text, p_intake boolean, p_next text)
returns void language plpgsql security definer set search_path = public as $$
declare old_c uuid;
begin
  if not public.car_can_manage(p_user) then raise exception 'Not allowed'; end if;
  select consultant_id into old_c from public.career_profiles where user_id = p_user;
  if p_consultant is distinct from old_c and not public.cvn_is_desk() then raise exception 'Only the desk can change the consultant'; end if;
  update public.career_profiles set consultant_id = p_consultant, stage = coalesce(p_stage, stage),
    intake_complete = coalesce(p_intake, intake_complete), next_step = nullif(trim(p_next), '')
  where user_id = p_user;
  if p_consultant is not null and p_consultant is distinct from old_c then
    insert into public.notifications (user_id, kind, title, link)
    select p_consultant, 'career', 'New job seeker assigned: ' || coalesce(professional_name, email), '/career/' || p_user from public.profiles where id = p_user;
    insert into public.notifications (user_id, kind, title, link)
    select p_user, 'career', 'Your job consultant is ' || coalesce(professional_name, email), '/career' from public.profiles where id = p_consultant;
  end if;
  if nullif(trim(p_next), '') is not null then
    insert into public.notifications (user_id, kind, title, body, link) values (p_user, 'career', 'Your next step', trim(p_next), '/career');
  end if;
end $$;

-- Coaching sessions --------------------------------------------------------------
create or replace function public.car_book_session(p_user uuid, p_topic text, p_times text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; c uuid; who text;
begin
  if not public.car_can_see(p_user) then raise exception 'Not allowed'; end if;
  if coalesce(trim(p_topic), '') = '' then raise exception 'Say what you want to work on'; end if;
  select consultant_id into c from public.career_profiles where user_id = p_user;
  insert into public.coaching_sessions (user_id, consultant_id, topic, preferred_times)
  values (p_user, c, trim(p_topic), nullif(trim(p_times), '')) returning id into v;
  select coalesce(professional_name, email) into who from public.profiles where id = p_user;
  if c is not null then
    insert into public.notifications (user_id, kind, title, body, link) values (c, 'coaching', 'Coaching request from ' || who, trim(p_topic), '/career/' || p_user);
  else
    perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'coaching', 'Coaching request from ' || who || ' (no consultant yet)', trim(p_topic), '/career/' || p_user);
  end if;
  return v;
end $$;

create or replace function public.car_update_session(p_id uuid, p_status text, p_when timestamptz, p_link text, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare s public.coaching_sessions;
begin
  select * into s from public.coaching_sessions where id = p_id;
  if s.id is null then raise exception 'Session not found'; end if;
  if s.user_id = auth.uid() and not public.car_can_manage(s.user_id) then
    if p_status <> 'cancelled' then raise exception 'You can cancel a session; your consultant confirms it'; end if;
    update public.coaching_sessions set status = 'cancelled' where id = p_id;
    if s.consultant_id is not null then
      insert into public.notifications (user_id, kind, title, link) values (s.consultant_id, 'coaching', 'A coaching session was cancelled', '/career/' || s.user_id);
    end if;
    return;
  end if;
  if not public.car_can_manage(s.user_id) then raise exception 'Not allowed'; end if;
  if p_status not in ('requested', 'confirmed', 'done', 'cancelled') then raise exception 'Unknown status'; end if;
  update public.coaching_sessions set status = p_status, scheduled_for = coalesce(p_when, scheduled_for),
    meet_link = coalesce(nullif(trim(p_link), ''), meet_link), notes = coalesce(nullif(trim(p_notes), ''), notes),
    consultant_id = coalesce(consultant_id, auth.uid())
  where id = p_id;
  insert into public.notifications (user_id, kind, title, body, link)
  values (s.user_id, 'coaching',
    case p_status when 'confirmed' then 'Coaching session confirmed' when 'done' then 'Notes from your coaching session'
                  when 'cancelled' then 'Coaching session cancelled' else 'Coaching session updated' end,
    case when p_when is not null then to_char(p_when at time zone 'UTC', 'Mon DD, HH24:MI') || ' UTC · ' else '' end || s.topic, '/career');
end $$;

-- Applications: tell the other side when the status changes.
create or replace function public.notify_application()
returns trigger language plpgsql security definer set search_path = public as $$
declare c uuid; who text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    new.updated_at := now(); return new;
  end if;
  new.updated_at := now();
  select consultant_id into c from public.career_profiles where user_id = new.user_id;
  if auth.uid() = new.user_id then
    if c is not null and new.status in ('applied', 'interview', 'offer', 'hired') then
      select coalesce(professional_name, email) into who from public.profiles where id = new.user_id;
      insert into public.notifications (user_id, kind, title, body, link)
      values (c, 'application', who || ': ' || new.status || ' · ' || new.company, new.role, '/career/' || new.user_id);
    end if;
  elsif auth.uid() is not null then
    insert into public.notifications (user_id, kind, title, body, link)
    values (new.user_id, 'application', 'Application update: ' || new.company, new.role || ' · ' || new.status, '/career');
  end if;
  return new;
end $$;
drop trigger if exists notify_application on public.job_applications;
create trigger notify_application before insert or update on public.job_applications for each row execute function public.notify_application();

-- Names for the people on a career center (member + consultant), for anyone who can see it.
create or replace function public.car_people(p_user uuid)
returns table (id uuid, name text, account_type text, member_id text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.account_type, p.member_id
  from public.profiles p
  where public.car_can_see(p_user) and p.id in (
    select p_user union select consultant_id from public.career_profiles where user_id = p_user
    union select consultant_id from public.coaching_sessions where user_id = p_user
    union select added_by from public.career_goals where user_id = p_user
    union select added_by from public.job_applications where user_id = p_user);
$$;

do $$ declare f text; begin
  foreach f in array array['car_open(uuid)', 'car_staff_update(uuid, uuid, text, boolean, text)', 'car_book_session(uuid, text, text)',
    'car_update_session(uuid, text, timestamptz, text, text)', 'car_people(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant select, insert, update, delete on public.career_profiles, public.career_goals, public.vision_items, public.coaching_sessions, public.job_applications to authenticated;

-- Staff pipeline (mirrors System Setup → Job Seeker Pipeline).
create or replace function public.car_pipeline()
returns table (user_id uuid, member_id text, name text, email text, country text, account_type text, paying boolean,
  target_role text, consultant_id uuid, consultant text, stage text, intake_complete boolean,
  applications bigint, interviews bigint, next_step text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.user_id, p.member_id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.email, p.country, p.account_type, p.paying,
    c.target_role, c.consultant_id, coalesce(k.professional_name, k.email), c.stage, c.intake_complete,
    (select count(*) from public.job_applications a where a.user_id = c.user_id and a.status <> 'saved'),
    (select count(*) from public.job_applications a where a.user_id = c.user_id and a.status in ('interview', 'offer', 'hired')),
    c.next_step, c.updated_at
  from public.career_profiles c join public.profiles p on p.id = c.user_id
  left join public.profiles k on k.id = c.consultant_id
  where public.car_can_manage(c.user_id)
  order by c.updated_at desc;
$$;
revoke execute on function public.car_pipeline() from public, anon;
grant execute on function public.car_pipeline() to authenticated;
