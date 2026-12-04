-- Configure control center modules for a branding, consulting & software engineering firm:
-- Firm profile & brand, Services & pricing (anyone can buy) + service requests, Departments, Rules & thresholds
-- (System Setup → Command Center), Integrations (System Setup → Integrations & Data), and an Activity log.

-- 1. Settings (firm profile, rules) -------------------------------------------------------
create table if not exists public.cvn_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) default auth.uid()
);
alter table public.cvn_settings enable row level security;
drop policy if exists settings_read on public.cvn_settings;
create policy settings_read on public.cvn_settings for select to authenticated using (true);
drop policy if exists settings_public on public.cvn_settings;
create policy settings_public on public.cvn_settings for select to anon using (key = 'firm');
drop policy if exists master_all on public.cvn_settings;
create policy master_all on public.cvn_settings for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());
grant select on public.cvn_settings to anon;
grant select, insert, update, delete on public.cvn_settings to authenticated;

insert into public.cvn_settings (key, value) values
 ('firm', jsonb_build_object(
    'name', 'ConVo Neighborhood', 'short_name', 'CVN', 'tagline', 'Think for the future.',
    'about', 'A branding, consulting and software engineering firm that teaches communities to think for the future.',
    'motto', 'ConVo is Conversation.', 'city', 'Austin, Texas', 'email', 'convoneighborhood@gmail.com', 'phone', '',
    'website', 'https://convo-neighborhood.vercel.app', 'portal', 'https://convo-neighborhood-portal.vercel.app',
    'logo_url', '', 'color_primary', '#e8701a', 'color_accent', '#d4a017', 'color_dark', '#2a1a0c',
    'instagram', '', 'facebook', '', 'linkedin', '', 'youtube', '', 'tiktok', '')),
 ('rules', jsonb_build_object(
    'min_weekly_coursework_hours', 6, 'min_coursework_share', 40, 'missed_deadlines_mentor', 2, 'off_track_weeks_upline', 2,
    'touchpoint_days', 14, 'training_months', 4, 'pass_mark', 80, 'retake_wait_hours', 24, 'attempts_before_mentor', 3))
on conflict (key) do nothing;

create or replace function public.cvn_rule(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> p_key)::numeric from public.cvn_settings where key = 'rules'), p_default);
$$;
grant execute on function public.cvn_rule(text, numeric) to authenticated;

-- Applying the onboarding rules to every test (pass mark, retake wait, attempts before mentor).
create or replace function public.cfg_apply_onboarding_rules()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.cvn_is_master() then raise exception 'Masters only'; end if;
  update public.onboarding_tests set
    pass_percent = case when graded then public.cvn_rule('pass_mark', 80)::int else pass_percent end,
    retake_wait_hours = public.cvn_rule('retake_wait_hours', 24)::int,
    max_attempts_before_mentor = public.cvn_rule('attempts_before_mentor', 3)::int;
  get diagnostics n = row_count;
  return n;
end $$;

-- SE weekly check-in uses the Command Center thresholds.
create or replace function public.se_checkin(p_cw numeric, p_as numeric, p_help boolean, p_conf int, p_claude int, p_wins text, p_blockers text)
returns public.se_checkins language plpgsql security definer set search_path = public as $$
declare r public.se_roster; c public.se_checkins; wk date := public.se_week(current_date); missed int; share numeric; st text; act text; esc text;
  off_weeks int; mentor uuid; up uuid; who text;
  min_hours numeric := public.cvn_rule('min_weekly_coursework_hours', 6);
  min_share numeric := public.cvn_rule('min_coursework_share', 40);
  miss_limit numeric := public.cvn_rule('missed_deadlines_mentor', 2);
  up_weeks numeric := public.cvn_rule('off_track_weeks_upline', 2);
begin
  select * into r from public.se_roster where user_id = auth.uid();
  if r.user_id is null or not public.se_can_see(auth.uid()) then raise exception 'Only Residents check in'; end if;
  select count(*) into missed from public.se_tasks where user_id = auth.uid() and status <> 'done' and due_date < current_date and due_date >= wk - 7;
  share := case when coalesce(p_cw, 0) + coalesce(p_as, 0) > 0 then round(100 * p_cw / (p_cw + p_as), 0) else 0 end;
  if missed >= miss_limit then st := 'Deadline Risk'; act := 'Mentor steps in this week to plan the overdue work';
  elsif p_help or coalesce(p_conf, 3) <= 2 then st := 'Needs Support'; act := 'Book time with your mentor and use the Claude mentor on the stuck topic';
  elsif coalesce(p_cw, 0) + coalesce(p_as, 0) = 0 then st := 'No Hours Logged'; act := 'Talk to your mentor about your schedule';
  elsif r.phase = 'training' and (coalesce(p_cw, 0) < min_hours or share < min_share) then st := 'Boost Coursework'; act := 'Shift hours from assignments to training until the share recovers';
  else st := 'Balanced'; act := 'Keep the current rhythm'; end if;
  select count(*) into off_weeks from (
    select balance_status from public.se_checkins where user_id = auth.uid() and week_of < wk order by week_of desc limit greatest(up_weeks::int - 1, 0)
  ) x where balance_status <> 'Balanced';
  esc := case when st = 'Balanced' then null when off_weeks + 1 >= up_weeks then 'Upline Escalation' else 'Mentor Handles' end;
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
        insert into public.notifications (user_id, kind, title, body, link) values (up, 'se_alert', 'Upline escalation · ' || who || ': ' || st, act, '/hq/' || auth.uid());
      else
        perform public.cvn_notify(array['owner', 'admin_assistant'], 'se_alert', 'Upline escalation · ' || who || ': ' || st, act, '/hq/' || auth.uid());
      end if;
    elsif mentor is null then
      perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'se_alert', 'SE alert · ' || who || ': ' || st || ' (no mentor yet)', act, '/hq/' || auth.uid());
    end if;
  end if;
  return c;
end $$;

-- New Residents get the configured training length.
create or replace function public.se_auto_roster()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.account_type = 'resident' then
    insert into public.se_roster (user_id, role_track, training_ends)
    values (new.id, nullif(new.role_category, ''), current_date + make_interval(months => public.cvn_rule('training_months', 4)::int)) on conflict do nothing;
  end if;
  return new;
end $$;

-- A logged meeting with a partner sets their next touchpoint (Command Center: days between touchpoints).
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
    update public.kinfolk_profiles set rapport_stage = case when rapport_stage in ('new', 'dormant') then 'engaged' else rapport_stage end,
      next_touchpoint = new.meeting_date + public.cvn_rule('touchpoint_days', 14)::int
    where user_id = new.partner_id;
    perform set_config('cvn.trusted', 'off', true);
  end if;
  return new;
end $$;

-- 2. Departments ---------------------------------------------------------------------------
create table if not exists public.cvn_departments (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  lead_id uuid references public.profiles (id) on delete set null,
  description text,
  position int not null default 0,
  active boolean not null default true
);
insert into public.cvn_departments (name, description, position)
select * from (values
  ('Branding', 'Brand identity, logos, brand strategy', 1),
  ('Consulting', 'Business consulting and business plans', 2),
  ('Software Engineering', 'Websites, apps, portals and the SE Training Hub', 3),
  ('Job Consulting', 'Job seekers: coaching, applications, vision boards', 4),
  ('Business Packaging', 'Packaging members'' businesses and side hustles', 5),
  ('Ghostwriting & Books', 'Book projects, drafts and compliance', 6),
  ('Operations', 'Admin, compliance, finance and the portal', 7)
) v(name, description, position)
where not exists (select 1 from public.cvn_departments);
alter table public.cvn_departments enable row level security;
drop policy if exists departments_read on public.cvn_departments;
create policy departments_read on public.cvn_departments for select to authenticated using (true);
drop policy if exists master_all on public.cvn_departments;
create policy master_all on public.cvn_departments for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());

-- 3. Services & pricing (anyone can buy from CVN) + requests ------------------------------------------
create table if not exists public.cvn_services (
  id uuid primary key default gen_random_uuid(),
  department text,
  name text not null,
  description text,
  price numeric(12, 2),
  price_label text,
  currency text not null default 'USD',
  unit text,
  image_url text check (image_url is null or image_url ~* '^https://'),
  featured boolean not null default false,
  active boolean not null default true,
  position int not null default 0,
  created_at timestamptz not null default now()
);
insert into public.cvn_services (department, name, description, price_label, position, featured)
select * from (values
  ('Branding', 'Brand identity package', 'Logo, colors, fonts and a brand guide.', 'Quote on request', 1, true),
  ('Consulting', 'Business plan', 'A full CVN business plan for your business.', 'Quote on request', 2, true),
  ('Consulting', 'Consulting session', 'One-on-one strategy session.', 'Quote on request', 3, false),
  ('Software Engineering', 'Website build', 'A modern website, built and deployed.', 'Quote on request', 4, true),
  ('Software Engineering', 'Web app or client portal', 'Custom portal with logins, dashboards and a database.', 'Quote on request', 5, false),
  ('Job Consulting', 'Job consulting package', 'Career plan, vision board, coaching and applications.', 'Quote on request', 6, true),
  ('Business Packaging', 'Business Packaging', 'Your business or side hustle packaged step by step.', 'Quote on request', 7, true),
  ('Ghostwriting & Books', 'Ghostwriting', 'Your book written, designed and published.', 'Quote on request', 8, false)
) v(department, name, description, price_label, position, featured)
where not exists (select 1 from public.cvn_services);
alter table public.cvn_services enable row level security;
drop policy if exists services_read on public.cvn_services;
create policy services_read on public.cvn_services for select to authenticated using (active or public.cvn_is_master());
drop policy if exists master_all on public.cvn_services;
create policy master_all on public.cvn_services for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  service_id uuid references public.cvn_services (id) on delete set null,
  service_name text not null,
  note text,
  status text not null default 'new' check (status in ('new', 'in_talks', 'project_opened', 'declined', 'withdrawn')),
  project_id uuid references public.projects (id) on delete set null,
  handled_by uuid references public.profiles (id),
  staff_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.service_requests enable row level security;
drop policy if exists requests_read on public.service_requests;
create policy requests_read on public.service_requests for select to authenticated using (user_id = auth.uid() or public.cvn_is_desk());
drop policy if exists requests_add on public.service_requests;
create policy requests_add on public.service_requests for insert to authenticated with check (
  user_id = auth.uid() and status = 'new' and exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'));
drop policy if exists requests_withdraw on public.service_requests;
create policy requests_withdraw on public.service_requests for update to authenticated using (user_id = auth.uid() and status = 'new') with check (user_id = auth.uid() and status = 'withdrawn');
drop policy if exists master_all on public.service_requests;
create policy master_all on public.service_requests for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());

create or replace function public.notify_service_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text; typ text;
begin
  select coalesce(professional_name, email), account_type into who, typ from public.profiles where id = new.user_id;
  perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'request',
    '🛍 ' || who || ' (' || replace(typ, '_', ' ') || ') wants: ' || new.service_name, new.note, '/configure/requests');
  return new;
end $$;
drop trigger if exists on_service_request on public.service_requests;
create trigger on_service_request after insert on public.service_requests for each row execute function public.notify_service_request();

create or replace function public.svc_update_request(p_id uuid, p_status text, p_note text, p_open_project boolean, p_lead uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare r public.service_requests; s public.cvn_services; pid uuid;
begin
  if not public.cvn_is_desk() then raise exception 'Not allowed'; end if;
  select * into r from public.service_requests where id = p_id;
  if r.id is null then raise exception 'Request not found'; end if;
  if p_open_project and r.project_id is null then
    select * into s from public.cvn_services where id = r.service_id;
    pid := public.prj_create(r.user_id, r.service_name, coalesce(s.department, 'Service'), coalesce(r.note, s.description), p_lead, current_date, null);
    p_status := 'project_opened';
  end if;
  update public.service_requests set status = coalesce(p_status, status), staff_note = coalesce(nullif(trim(p_note), ''), staff_note),
    project_id = coalesce(pid, project_id), handled_by = auth.uid(), updated_at = now()
  where id = p_id;
  if p_status is distinct from r.status and p_status in ('in_talks', 'declined') then
    insert into public.notifications (user_id, kind, title, body, link)
    values (r.user_id, 'request', case p_status when 'in_talks' then 'We received your request for ' || r.service_name || ' and will reach out'
      else 'Update on your request for ' || r.service_name end, nullif(trim(p_note), ''), '/shop');
  end if;
  return coalesce(pid, r.project_id);
end $$;

-- 4. Integrations (System Setup → Integrations & Data). No secrets are stored here. ------------------
create table if not exists public.cvn_integrations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  purpose text,
  feeds text,
  status text not null default 'not_connected' check (status in ('connected', 'in_use', 'planned', 'not_connected', 'waiting')),
  phase int,
  link text,
  notes text,
  position int not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.cvn_integrations (name, purpose, feeds, status, phase, link, position, notes)
select * from (values
  ('Supabase (member database)', 'Stores every account, role and login', 'Login portal, all workstations', 'connected', 1, 'https://supabase.com/dashboard/project/kdctghthbbdcnbvkdzdp', 1, null),
  ('Google sign-in', 'Continue with Google on the login page', 'Sign-in and registration', 'connected', 1, 'https://console.cloud.google.com/apis/credentials?project=convo-neighborhood-portal', 2, 'App is in Testing mode: add test users, or publish once the privacy policy page is up.'),
  ('Vercel', 'Hosts the website and the portal', 'Every page', 'connected', 1, 'https://vercel.com/con-vo-neighborhood', 3, null),
  ('GitHub', 'Code and version history', 'Portal code', 'connected', 1, 'https://github.com/ConVoneighborhood/ConVo-Neighborhood', 4, null),
  ('Google Sheets (System Setup)', 'Blueprint and tracker', 'Member Registry, SE Hub, meetings', 'in_use', 1, 'https://docs.google.com/spreadsheets/d/13vxvLJf9xPsm2L96mIgvuEucALEQvpy9Q55Ijw8wNnA', 5, null),
  ('Custom domain (convoneighborhood.com)', 'Point the domain at the website and portal', 'Website, portal', 'planned', 1, null, 6, 'Domain is at Hostinger.'),
  ('Translation', 'Language switch across the site', 'Every page', 'not_connected', 1, null, 7, null),
  ('In-portal chat', 'Members message each other inside the portal', 'Workstations', 'planned', 2, null, 8, 'Project messages are live; member-to-member chat is next.'),
  ('Email notifications', 'Email alerts to Owner, Admin, mentors and uplines', 'Notifications', 'not_connected', 2, null, 9, 'In-portal notifications are live.'),
  ('Claude API', 'Claude mentor inside the SE Training Hub', 'Hero HQ', 'planned', 3, null, 10, 'Today the mentor button opens Claude.ai with a chapter prompt.'),
  ('Stripe', 'Payments; marks members as paying', 'Invoices, Member Registry', 'not_connected', 5, null, 11, 'Invoices accept a payment link today.'),
  ('Meeting transcription', 'Transcripts for meetings', 'Meetings & rapport', 'not_connected', 5, null, 12, 'Transcript links can be added to meetings today.'),
  ('profitize.ai', 'To be confirmed', 'To be confirmed', 'waiting', 5, null, 13, 'Waiting for the link and what it should do.'),
  ('SuiteDash (old)', 'Being replaced by the CVN Portal CRM', 'Neighbors', 'in_use', 2, null, 14, 'Export clients, files and invoices before the annual renewal.')
) v(name, purpose, feeds, status, phase, link, position, notes)
where not exists (select 1 from public.cvn_integrations);
alter table public.cvn_integrations enable row level security;
drop policy if exists master_all on public.cvn_integrations;
create policy master_all on public.cvn_integrations for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());

-- 5. Activity log: every change on the platform, for clean-up and accountability. -------------------
create table if not exists public.cvn_audit (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid,
  table_name text not null,
  op text not null,
  row_key text,
  changes jsonb
);
create index if not exists cvn_audit_at_idx on public.cvn_audit (at desc);
alter table public.cvn_audit enable row level security;
drop policy if exists master_read on public.cvn_audit;
create policy master_read on public.cvn_audit for select to authenticated using (public.cvn_is_master());

create or replace function public.cvn_audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; diff jsonb; k text; rk text;
begin
  o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  rk := coalesce(n, o) ->> 'id';
  if rk is null then rk := coalesce(coalesce(n, o) ->> 'user_id', '') || coalesce('/' || (coalesce(n, o) ->> 'step_id'), '') || coalesce('/' || (coalesce(n, o) ->> 'chapter'), '') || coalesce('/' || (coalesce(n, o) ->> 'key'), ''); end if;
  if tg_op = 'UPDATE' then
    diff := '{}'::jsonb;
    for k in select jsonb_object_keys(n) loop
      if k not in ('updated_at') and (o -> k) is distinct from (n -> k) then
        diff := diff || jsonb_build_object(k, jsonb_build_object('from', o -> k, 'to', n -> k));
      end if;
    end loop;
    if diff = '{}'::jsonb then return null; end if;
  else
    diff := coalesce(n, o);
  end if;
  insert into public.cvn_audit (actor, table_name, op, row_key, changes) values (auth.uid(), tg_table_name, lower(tg_op), rk, diff);
  return null;
end $$;

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('cvn_audit', 'notifications', 'onboarding_answers') loop
    execute format('drop trigger if exists zz_audit on public.%I', t.tablename);
    execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.cvn_audit_row()', t.tablename);
  end loop;
end $$;

-- Every new table also gets the master policy.
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('cvn_audit') loop
    execute format('drop policy if exists master_all on public.%I', t.tablename);
    execute format('create policy master_all on public.%I for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master())', t.tablename);
  end loop;
end $$;

do $$ declare f text; begin
  foreach f in array array['cfg_apply_onboarding_rules()', 'svc_update_request(uuid, text, text, boolean, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant select, insert, update, delete on public.cvn_departments, public.cvn_services, public.service_requests, public.cvn_integrations to authenticated;
grant select on public.cvn_audit to authenticated;
