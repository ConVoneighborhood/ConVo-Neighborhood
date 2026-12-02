-- Kinfolk workstation (Alliance hall): partner profile, partnership board, referrals, shared projects,
-- mentee view and meeting log (mirrors System Setup → Rapport Contacts and Meetings & Rapport).

-- 1. Partner profiles ------------------------------------------------------------
create table if not exists public.kinfolk_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  partner_type text not null default 'partner' check (partner_type in ('inside_partner', 'outside_partner', 'partner', 'brand_ambassador', 'mentor')),
  organization text,
  offer text,
  website text check (website is null or website ~* '^https://'),
  agreement_url text check (agreement_url is null or agreement_url ~* '^https://'),
  rapport_stage text not null default 'new' check (rapport_stage in ('new', 'engaged', 'active', 'strong', 'dormant')),
  relationship_owner_id uuid references public.profiles (id) on delete set null,
  next_touchpoint date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.kin_is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'
    and account_type in ('kinfolk', 'owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite', 'board', 'mentor', 'supervisor'));
$$;

-- Firm side (desk + leadership + mentors/supervisors) sees rapport details; partners see only their own.
create or replace function public.kin_is_firm()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'
    and account_type in ('owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite', 'board', 'mentor', 'supervisor'));
$$;

create or replace function public.kinfolk_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null or public.cvn_is_desk() or current_setting('cvn.trusted', true) = 'on' then return new; end if;
  new.rapport_stage := old.rapport_stage;
  new.relationship_owner_id := old.relationship_owner_id;
  new.agreement_url := old.agreement_url;
  new.next_touchpoint := old.next_touchpoint;
  return new;
end $$;
drop trigger if exists kinfolk_guard on public.kinfolk_profiles;
create trigger kinfolk_guard before update on public.kinfolk_profiles for each row execute function public.kinfolk_guard();

create or replace function public.kinfolk_auto_open()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.account_type = 'kinfolk' then insert into public.kinfolk_profiles (user_id) values (new.id) on conflict do nothing; end if;
  return new;
end $$;
drop trigger if exists kinfolk_auto_open on public.profiles;
create trigger kinfolk_auto_open after insert or update of account_type on public.profiles for each row execute function public.kinfolk_auto_open();
insert into public.kinfolk_profiles (user_id) select id from public.profiles where account_type = 'kinfolk' on conflict do nothing;

alter table public.kinfolk_profiles enable row level security;
drop policy if exists kin_profiles_read on public.kinfolk_profiles;
create policy kin_profiles_read on public.kinfolk_profiles for select to authenticated using ((user_id = auth.uid() and public.kin_is_member()) or public.kin_is_firm());
drop policy if exists kin_profiles_update on public.kinfolk_profiles;
create policy kin_profiles_update on public.kinfolk_profiles for update to authenticated
  using ((user_id = auth.uid() and public.kin_is_member()) or public.cvn_is_desk())
  with check ((user_id = auth.uid() and public.kin_is_member()) or public.cvn_is_desk());

-- 2. Partnership board -------------------------------------------------------------
create table if not exists public.partner_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  kind text not null default 'opportunity' check (kind in ('opportunity', 'announcement', 'offer', 'request')),
  title text not null check (length(trim(title)) > 0),
  body text,
  url text check (url is null or url ~* '^https://'),
  open boolean not null default true,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.partner_interest (
  post_id uuid references public.partner_posts (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade default auth.uid(),
  note text,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.partner_posts enable row level security;
alter table public.partner_interest enable row level security;
drop policy if exists posts_read on public.partner_posts;
create policy posts_read on public.partner_posts for select to authenticated using (public.kin_is_member());
drop policy if exists posts_add on public.partner_posts;
create policy posts_add on public.partner_posts for insert to authenticated with check (
  public.kin_is_member() and author_id = auth.uid() and (kind in ('offer', 'request') or public.cvn_is_desk()) and (not pinned or public.cvn_is_desk()));
drop policy if exists posts_edit on public.partner_posts;
create policy posts_edit on public.partner_posts for update to authenticated using (author_id = auth.uid() or public.cvn_is_desk()) with check (author_id = auth.uid() or public.cvn_is_desk());
drop policy if exists posts_remove on public.partner_posts;
create policy posts_remove on public.partner_posts for delete to authenticated using (author_id = auth.uid() or public.cvn_is_desk());
drop policy if exists interest_read on public.partner_interest;
create policy interest_read on public.partner_interest for select to authenticated using (
  user_id = auth.uid() or public.cvn_is_desk() or exists (select 1 from public.partner_posts p where p.id = post_id and p.author_id = auth.uid()));
drop policy if exists interest_add on public.partner_interest;
create policy interest_add on public.partner_interest for insert to authenticated with check (public.kin_is_member() and user_id = auth.uid());
drop policy if exists interest_remove on public.partner_interest;
create policy interest_remove on public.partner_interest for delete to authenticated using (user_id = auth.uid());

create or replace function public.notify_partner_interest()
returns trigger language plpgsql security definer set search_path = public as $$
declare p public.partner_posts; who text;
begin
  select * into p from public.partner_posts where id = new.post_id;
  select coalesce(professional_name, email) into who from public.profiles where id = new.user_id;
  if p.author_id <> new.user_id then
    insert into public.notifications (user_id, kind, title, body, link)
    values (p.author_id, 'partnership', who || ' is interested: ' || p.title, new.note, '/kinfolk#board');
  end if;
  return new;
end $$;
drop trigger if exists on_partner_interest on public.partner_interest;
create trigger on_partner_interest after insert on public.partner_interest for each row execute function public.notify_partner_interest();

create or replace function public.notify_partner_post()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text;
begin
  select coalesce(professional_name, email) into who from public.profiles where id = new.author_id;
  if public.cvn_is_desk() then
    insert into public.notifications (user_id, kind, title, body, link)
    select id, 'partnership', 'New on the partnership board: ' || new.title, left(new.body, 200), '/kinfolk#board'
    from public.profiles where account_type = 'kinfolk' and status = 'approved' and id <> new.author_id;
  else
    perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'partnership', who || ' posted: ' || new.title, left(new.body, 200), '/kinfolk#board');
  end if;
  return new;
end $$;
drop trigger if exists on_partner_post on public.partner_posts;
create trigger on_partner_post after insert on public.partner_posts for each row execute function public.notify_partner_post();

-- 3. Referrals ------------------------------------------------------------------------
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  name text not null check (length(trim(name)) > 0),
  email text,
  phone text,
  organization text,
  need text,
  note text,
  status text not null default 'new' check (status in ('new', 'contacted', 'meeting', 'won', 'lost')),
  owner_id uuid references public.profiles (id) on delete set null,
  converted_user_id uuid references public.profiles (id) on delete set null,
  staff_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);
alter table public.referrals enable row level security;
drop policy if exists referrals_read on public.referrals;
create policy referrals_read on public.referrals for select to authenticated using (referrer_id = auth.uid() or public.cvn_is_desk() or owner_id = auth.uid());
drop policy if exists referrals_add on public.referrals;
create policy referrals_add on public.referrals for insert to authenticated with check (public.kin_is_member() and referrer_id = auth.uid() and status = 'new');

create or replace function public.notify_referral()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text;
begin
  select coalesce(professional_name, email) into who from public.profiles where id = new.referrer_id;
  perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'referral', 'New referral from ' || who || ': ' || new.name,
    coalesce(new.need, new.organization), '/kinfolk#referrals');
  return new;
end $$;
drop trigger if exists on_referral on public.referrals;
create trigger on_referral after insert on public.referrals for each row execute function public.notify_referral();

create or replace function public.kin_update_referral(p_id uuid, p_status text, p_owner uuid, p_converted uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.referrals;
begin
  select * into r from public.referrals where id = p_id;
  if r.id is null then raise exception 'Referral not found'; end if;
  if not (public.cvn_is_desk() or r.owner_id = auth.uid()) then raise exception 'Not allowed'; end if;
  if p_status not in ('new', 'contacted', 'meeting', 'won', 'lost') then raise exception 'Unknown status'; end if;
  update public.referrals set status = p_status, owner_id = case when public.cvn_is_desk() then p_owner else owner_id end,
    converted_user_id = p_converted, staff_note = nullif(trim(p_note), ''), updated_at = now()
  where id = p_id;
  if p_status is distinct from r.status then
    insert into public.notifications (user_id, kind, title, link)
    values (r.referrer_id, 'referral', case p_status when 'won' then '🎉 Your referral ' || r.name || ' became a Neighbor. Thank you!'
      when 'lost' then 'Referral update: ' || r.name || ' did not move forward' else 'Referral update: ' || r.name || ' · ' || p_status end, '/kinfolk#referrals');
  end if;
  if p_owner is not null and p_owner is distinct from r.owner_id and public.cvn_is_desk() then
    insert into public.notifications (user_id, kind, title, link) values (p_owner, 'referral', 'Referral assigned to you: ' || r.name, '/kinfolk#referrals');
  end if;
end $$;

-- 4. Shared projects: add partners to a Neighbor project ---------------------------------
create table if not exists public.project_members (
  project_id uuid references public.projects (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  role text not null default 'partner',
  added_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
alter table public.project_members enable row level security;

create or replace function public.prj_can_see(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.prj_can_manage(p_project) or exists (
    select 1 from public.profiles me where me.id = auth.uid() and me.status = 'approved' and (
      exists (select 1 from public.projects pr where pr.id = p_project and pr.client_id = auth.uid())
      or exists (select 1 from public.project_members m where m.project_id = p_project and m.user_id = auth.uid())));
$$;

drop policy if exists members_read on public.project_members;
create policy members_read on public.project_members for select to authenticated using (public.prj_can_see(project_id));

create or replace function public.prj_set_member(p_project uuid, p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.prj_can_manage(p_project) then raise exception 'Not allowed'; end if;
  if p_on then
    select title into t from public.projects where id = p_project;
    insert into public.project_members (project_id, user_id, added_by) values (p_project, p_user, auth.uid()) on conflict do nothing;
    insert into public.notifications (user_id, kind, title, link) values (p_user, 'project', 'You were added to a shared project: ' || t, '/projects/' || p_project);
  else
    delete from public.project_members where project_id = p_project and user_id = p_user;
  end if;
end $$;

-- prj_people also lists partners on the project.
create or replace function public.prj_people(p_project uuid)
returns table (id uuid, name text, account_type text, member_id text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.account_type, p.member_id
  from public.profiles p
  where public.prj_can_see(p_project) and p.id in (
    select client_id from public.projects where id = p_project
    union select lead_id from public.projects where id = p_project
    union select user_id from public.project_members where project_id = p_project
    union select sender_id from public.project_messages where project_id = p_project
    union select author_id from public.project_updates where project_id = p_project
    union select added_by from public.project_files where project_id = p_project);
$$;

-- Messages from a partner notify the client too.
create or replace function public.notify_project_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare pr public.projects; who text;
begin
  select * into pr from public.projects where id = new.project_id;
  select coalesce(professional_name, email) into who from public.profiles where id = new.sender_id;
  insert into public.notifications (user_id, kind, title, body, link)
  select distinct u, 'message', case when u = pr.client_id then 'New message on ' || pr.title else who || ' · ' || pr.title end, left(new.body, 200), '/projects/' || pr.id
  from (
    select pr.client_id as u where new.sender_id <> pr.client_id
    union select pr.lead_id where pr.lead_id is not null
    union select m.user_id from public.project_members m where m.project_id = pr.id
    union select id from public.profiles where account_type in ('owner', 'admin', 'admin_assistant') and status = 'approved' and new.sender_id = pr.client_id
  ) x where u is not null and u <> new.sender_id;
  return new;
end $$;

-- 5. Mentorships ---------------------------------------------------------------------------
create table if not exists public.mentorships (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.profiles (id) on delete cascade,
  mentee_id uuid not null references public.profiles (id) on delete cascade,
  focus text,
  active boolean not null default true,
  started_on date not null default current_date,
  ended_on date,
  created_by uuid references public.profiles (id) default auth.uid(),
  unique (mentor_id, mentee_id)
);
alter table public.mentorships enable row level security;
drop policy if exists mentorships_read on public.mentorships;
create policy mentorships_read on public.mentorships for select to authenticated using (mentor_id = auth.uid() or mentee_id = auth.uid() or public.cvn_is_desk());

create or replace function public.kin_set_mentorship(p_mentor uuid, p_mentee uuid, p_focus text, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
declare mn text; me text;
begin
  if not public.cvn_is_desk() then raise exception 'Only the desk can pair mentors'; end if;
  if p_mentor = p_mentee then raise exception 'Pick two different people'; end if;
  insert into public.mentorships (mentor_id, mentee_id, focus, active, created_by) values (p_mentor, p_mentee, nullif(trim(p_focus), ''), p_active, auth.uid())
  on conflict (mentor_id, mentee_id) do update set active = excluded.active, focus = coalesce(excluded.focus, mentorships.focus),
    ended_on = case when excluded.active then null else current_date end;
  if p_active then
    select coalesce(professional_name, email) into mn from public.profiles where id = p_mentor;
    select coalesce(professional_name, email) into me from public.profiles where id = p_mentee;
    insert into public.notifications (user_id, kind, title, link) values
      (p_mentor, 'mentee', 'New mentee: ' || me, '/kinfolk#mentees'),
      (p_mentee, 'mentee', 'Your mentor is ' || mn, '/dashboard');
  end if;
end $$;

-- Mentee view: progress for each active mentee of the caller (desk sees every pairing).
create or replace function public.kin_mentees()
returns table (mentorship_id uuid, mentor_id uuid, mentor text, mentee_id uuid, name text, member_id text, account_type text, focus text,
  started_on date, tests_done bigint, tests_total bigint, failed_recent bigint, last_activity timestamptz,
  career_stage text, applications bigint)
language sql stable security definer set search_path = public as $$
  select m.id, m.mentor_id, coalesce(mp.professional_name, mp.email), p.id, coalesce(p.professional_name, p.email), p.member_id, p.account_type, m.focus, m.started_on,
    (select count(*) from public.onboarding_tests t where t.is_active and public.onb_test_done(p.id, t.id)),
    (select count(*) from public.onboarding_tests t where t.is_active),
    (select count(*) from public.onboarding_attempts a where a.user_id = p.id and a.passed = false and a.graded_at > now() - interval '14 days'),
    greatest((select max(coalesce(a.submitted_at, a.started_at)) from public.onboarding_attempts a where a.user_id = p.id),
             (select max(j.updated_at) from public.job_applications j where j.user_id = p.id)),
    (select c.stage from public.career_profiles c where c.user_id = p.id),
    (select count(*) from public.job_applications j where j.user_id = p.id and j.status <> 'saved')
  from public.mentorships m join public.profiles p on p.id = m.mentee_id join public.profiles mp on mp.id = m.mentor_id
  where m.active and (m.mentor_id = auth.uid() or public.cvn_is_desk())
    and exists (select 1 from public.profiles me where me.id = auth.uid() and me.status = 'approved')
  order by m.started_on desc;
$$;

-- Mentee alerts: a graded onboarding test tells the mentee's mentors.
create or replace function public.notify_mentor_on_grade()
returns trigger language plpgsql security definer set search_path = public as $$
declare tt text; who text;
begin
  if new.passed is null or (tg_op = 'UPDATE' and old.passed is not distinct from new.passed) then return new; end if;
  select title into tt from public.onboarding_tests where id = new.test_id;
  select coalesce(professional_name, email) into who from public.profiles where id = new.user_id;
  insert into public.notifications (user_id, kind, title, body, link)
  select m.mentor_id, 'mentee', who || case when new.passed then ' passed ' else ' did not pass ' end || tt,
    'Score ' || coalesce(round(new.percent)::text, '?') || '% · attempt ' || new.attempt_no, '/kinfolk#mentees'
  from public.mentorships m where m.mentee_id = new.user_id and m.active;
  return new;
end $$;
drop trigger if exists notify_mentor_on_grade on public.onboarding_attempts;
create trigger notify_mentor_on_grade after insert or update of passed on public.onboarding_attempts for each row execute function public.notify_mentor_on_grade();

-- 6. Meeting log (Meetings & Rapport) ----------------------------------------------------------
create sequence if not exists public.meeting_no_seq;
create table if not exists public.kin_meetings (
  id uuid primary key default gen_random_uuid(),
  meeting_no text unique not null default ('M-' || lpad(nextval('public.meeting_no_seq')::text, 3, '0')),
  logged_by uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  meeting_date date not null default current_date,
  meeting_type text not null default 'Check-in',
  partner_id uuid references public.profiles (id) on delete set null,
  mentee_id uuid references public.profiles (id) on delete set null,
  contact_name text,
  attendees text,
  topic text not null,
  rapport_rating int check (rapport_rating between 1 and 5),
  outcome text,
  follow_up text,
  follow_up_owner text,
  follow_up_due date,
  transcript_required boolean not null default true,
  transcript_url text check (transcript_url is null or transcript_url ~* '^https://'),
  created_at timestamptz not null default now()
);
alter table public.kin_meetings enable row level security;
drop policy if exists meetings_read on public.kin_meetings;
create policy meetings_read on public.kin_meetings for select to authenticated using (
  logged_by = auth.uid() or partner_id = auth.uid() or public.cvn_is_desk()
  or exists (select 1 from public.mentorships m where m.mentee_id = kin_meetings.mentee_id and m.mentor_id = auth.uid()));
drop policy if exists meetings_add on public.kin_meetings;
create policy meetings_add on public.kin_meetings for insert to authenticated with check (logged_by = auth.uid() and public.kin_is_member());
drop policy if exists meetings_edit on public.kin_meetings;
create policy meetings_edit on public.kin_meetings for update to authenticated using (logged_by = auth.uid() or public.cvn_is_desk()) with check (logged_by = auth.uid() or public.cvn_is_desk());
drop policy if exists meetings_remove on public.kin_meetings;
create policy meetings_remove on public.kin_meetings for delete to authenticated using (logged_by = auth.uid() or public.cvn_is_desk());

-- A logged meeting moves the partner's rapport forward and tells the desk.
create or replace function public.notify_meeting()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text;
begin
  select coalesce(professional_name, email) into who from public.profiles where id = new.logged_by;
  perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'meeting',
    'Meeting logged by ' || who || ': ' || new.topic,
    case when new.transcript_required and new.transcript_url is null then 'Transcript missing' else new.outcome end, '/kinfolk#meetings');
  if new.partner_id is not null then
    perform set_config('cvn.trusted', 'on', true);
    update public.kinfolk_profiles set rapport_stage = case when rapport_stage in ('new', 'dormant') then 'engaged' else rapport_stage end
    where user_id = new.partner_id;
    perform set_config('cvn.trusted', 'off', true);
  end if;
  return new;
end $$;
drop trigger if exists on_meeting on public.kin_meetings;
create trigger on_meeting after insert on public.kin_meetings for each row execute function public.notify_meeting();

-- Partner directory (Rapport Contacts): desk and staff.
create or replace function public.kin_directory()
returns table (user_id uuid, member_id text, name text, email text, country text, partner_type text, organization text, offer text,
  website text, rapport_stage text, relationship_owner_id uuid, relationship_owner text, next_touchpoint date,
  meetings bigint, last_meeting date, referrals bigint, referrals_won bigint, mentees bigint, avg_rating numeric)
language sql stable security definer set search_path = public as $$
  select k.user_id, p.member_id, coalesce(p.professional_name, p.email), case when public.cvn_is_desk() then p.email end, p.country,
    k.partner_type, k.organization, k.offer, k.website, k.rapport_stage, k.relationship_owner_id, coalesce(o.professional_name, o.email), k.next_touchpoint,
    (select count(*) from public.kin_meetings m where m.partner_id = k.user_id or m.logged_by = k.user_id),
    (select max(meeting_date) from public.kin_meetings m where m.partner_id = k.user_id or m.logged_by = k.user_id),
    (select count(*) from public.referrals r where r.referrer_id = k.user_id),
    (select count(*) from public.referrals r where r.referrer_id = k.user_id and r.status = 'won'),
    (select count(*) from public.mentorships x where x.mentor_id = k.user_id and x.active),
    (select round(avg(rapport_rating), 1) from public.kin_meetings m where m.partner_id = k.user_id)
  from public.kinfolk_profiles k join public.profiles p on p.id = k.user_id left join public.profiles o on o.id = k.relationship_owner_id
  where public.kin_is_firm() and p.status = 'approved'
  order by coalesce(p.professional_name, p.email);
$$;

-- Partnership board with author names and interest, for partners and the firm.
create or replace function public.kin_board()
returns table (id uuid, author_id uuid, author text, author_org text, kind text, title text, body text, url text, open boolean, pinned boolean,
  created_at timestamptz, interested bigint, mine_interested boolean)
language sql stable security definer set search_path = public as $$
  select b.id, b.author_id, coalesce(p.professional_name, p.email), k.organization, b.kind, b.title, b.body, b.url, b.open, b.pinned, b.created_at,
    (select count(*) from public.partner_interest i where i.post_id = b.id),
    exists (select 1 from public.partner_interest i where i.post_id = b.id and i.user_id = auth.uid())
  from public.partner_posts b join public.profiles p on p.id = b.author_id left join public.kinfolk_profiles k on k.user_id = b.author_id
  where public.kin_is_member()
  order by b.pinned desc, b.open desc, b.created_at desc;
$$;

do $$ declare f text; begin
  foreach f in array array['kin_is_member()', 'kin_update_referral(uuid, text, uuid, uuid, text)', 'prj_set_member(uuid, uuid, boolean)',
    'kin_set_mentorship(uuid, uuid, text, boolean)', 'kin_mentees()', 'kin_directory()', 'kin_board()', 'kin_is_firm()', 'prj_people(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant select, insert, update, delete on public.kinfolk_profiles, public.partner_posts, public.partner_interest, public.referrals,
  public.project_members, public.mentorships, public.kin_meetings to authenticated;
grant usage on sequence public.meeting_no_seq to authenticated;

-- A mentee can see their mentor's name.
create or replace function public.kin_mentor_names()
returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.professional_name, split_part(p.email, '@', 1)) from public.profiles p
  where p.id in (select mentor_id from public.mentorships where mentee_id = auth.uid() and active);
$$;
revoke execute on function public.kin_mentor_names() from public, anon;
grant execute on function public.kin_mentor_names() to authenticated;
