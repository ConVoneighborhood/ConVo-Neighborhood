-- Workload: every service ordered is one project in line. The firm starts up to a weekly limit (5 to begin with),
-- customers get a reply date and an estimated start week from the real line, and work is timed.
-- The limit never changes by itself: work_rhythm() suggests a new one and the Owner or Admin approves it.
insert into public.cvn_settings (key, value) values
  ('workload', '{"weekly_limit": 5, "reply_days": 2, "days_off": ["2027-01-01"]}') on conflict (key) do nothing;

create table if not exists public.work_jobs (
  id uuid primary key default gen_random_uuid(),
  service text not null check (length(trim(service)) between 1 and 120),
  detail text check (detail is null or length(detail) <= 1000),
  customer text not null check (length(trim(customer)) between 1 and 200),
  email text check (email is null or length(email) <= 254),
  phone text check (phone is null or length(phone) <= 60),
  priority int not null default 0 check (priority in (0, 1, 2)), -- 0 waiting list, 1 priority hold paid, 2 paid in full
  code text check (code is null or length(code) <= 40),
  status text not null default 'waiting' check (status in ('waiting', 'active', 'done', 'cancelled')),
  lead_id uuid references public.profiles (id) on delete set null,
  reply_by date,
  replied_at timestamptz,
  promised_week date,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists work_jobs_status on public.work_jobs (status, priority desc, created_at);
create table if not exists public.work_time (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.work_jobs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  minutes int check (minutes between 0 and 1440) -- null while the timer runs
);
create unique index if not exists work_time_one_running on public.work_time (user_id) where minutes is null;
create index if not exists work_time_job on public.work_time (job_id);
-- Everything goes through the functions below; nobody reads or writes the tables directly.
alter table public.work_jobs enable row level security;
alter table public.work_time enable row level security;
revoke all on public.work_jobs, public.work_time from anon, authenticated;

-- Residents, staff and the desk.
create or replace function public.work_team()
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_desk() or exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'
    and account_type not in ('neighbor', 'job_seeker', 'kinfolk'));
$$;
create or replace function public.work_today() returns date language sql stable as $$ select (now() at time zone 'America/Chicago')::date $$;
create or replace function public.work_monday(d timestamptz default now()) returns date language sql stable as $$
  select date_trunc('week', d at time zone 'America/Chicago')::date $$;
create or replace function public.work_setting(k text) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> k)::int from public.cvn_settings where key = 'workload'), case k when 'weekly_limit' then 5 else 2 end) $$;

-- The date n business days from today, skipping weekends and the firm's days off.
create or replace function public.work_reply_date(n int)
returns date language plpgsql stable security definer set search_path = public as $$
declare d date := public.work_today(); left_days int := n; off jsonb;
begin
  select value -> 'days_off' into off from public.cvn_settings where key = 'workload';
  while left_days > 0 loop
    d := d + 1;
    if extract(isodow from d) < 6 and not coalesce(off ? d::text, false) then left_days := left_days - 1; end if;
  end loop;
  return d;
end $$;

-- Projects that already use this week's places: everything open, plus anything started and finished this week.
create or replace function public.work_used()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.work_jobs
  where status = 'active' or (status = 'done' and started_at >= (public.work_monday()::timestamp at time zone 'America/Chicago')) $$;
-- The week (its Monday) in which the project at this place in line can start. From Thursday on, new work starts next week.
create or replace function public.work_week_for(place int)
returns date language sql stable security definer set search_path = public as $$
  with s as (select greatest(1, public.work_setting('weekly_limit')) lim,
    case when extract(isodow from public.work_today()) <= 3
      then greatest(0, public.work_setting('weekly_limit') - public.work_used()) else 0 end free)
  select case when place <= free then public.work_monday()
    else public.work_monday() + 7 * ceil((place - free)::numeric / lim)::int end from s $$;

-- What a customer sees before ordering: when they hear from us and about when the work starts.
create or replace function public.work_outlook(p_count int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare w date; ahead int; weeks int; days int;
begin
  select count(*) into ahead from public.work_jobs where status = 'waiting';
  w := public.work_week_for(ahead + least(greatest(coalesce(p_count, 1), 1), 12));
  weeks := (w - public.work_monday()) / 7;
  days := public.work_setting('reply_days') + case when weeks >= 4 then 3 when weeks >= 2 then 1 else 0 end;
  return jsonb_build_object('reply_by', public.work_reply_date(days), 'week', w);
end $$;

-- The website's checkout sends every order here. It lands in the Website inbox (with its spam limits) and in line.
-- Returns null when it was not saved, and the website then offers email instead.
create or replace function public.work_order(p_name text, p_email text, p_phone text, p_spot text, p_code text, p_items jsonb, p_body text, p_ref text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o jsonb; n int; hold boolean := p_spot = 'hold';
begin
  if jsonb_typeof(p_items) is distinct from 'array' then return null; end if;
  n := jsonb_array_length(p_items);
  if n not between 1 and 12 or exists (select 1 from jsonb_array_elements(p_items) i
    where length(trim(coalesce(i ->> 'service', ''))) not between 1 and 120) then return null; end if;
  o := public.work_outlook(n);
  if not public.cvn_site_message('waitlist', p_name, p_email, p_phone,
    left(case when hold then 'Priority spot ' || coalesce(p_code, '') else 'Order: ' || (select string_agg(i ->> 'service', ', ') from jsonb_array_elements(p_items) i) end, 300),
    'Promised a reply by: ' || to_char((o ->> 'reply_by')::date, 'FMDay, FMMonth FMDD') || E'\nEstimated start: week of ' || to_char((o ->> 'week')::date, 'FMMonth FMDD')
      || E'\n\n' || left(p_body, 15000), p_ref) then return null; end if;
  insert into public.work_jobs (service, detail, customer, email, phone, code, reply_by, promised_week)
  select trim(i ->> 'service'), left(nullif(trim(i ->> 'detail'), ''), 1000), trim(p_name), nullif(lower(trim(p_email)), ''), nullif(trim(p_phone), ''),
    left(nullif(p_code, ''), 40), (o ->> 'reply_by')::date, (o ->> 'week')::date from jsonb_array_elements(p_items) i;
  return o;
end $$;

-- Team actions --------------------------------------------------------------------------------
create or replace function public.work_add(p_service text, p_customer text, p_email text default null, p_phone text default null, p_detail text default null, p_priority int default 0)
returns uuid language plpgsql security definer set search_path = public as $$
declare o jsonb := public.work_outlook(1); j uuid;
begin
  if not public.cvn_is_desk() then raise exception 'Not allowed'; end if;
  insert into public.work_jobs (service, detail, customer, email, phone, priority, reply_by, promised_week)
  values (trim(p_service), nullif(trim(p_detail), ''), trim(p_customer), nullif(lower(trim(p_email)), ''), nullif(trim(p_phone), ''), coalesce(p_priority, 0), (o ->> 'reply_by')::date, (o ->> 'week')::date)
  returning id into j;
  return j;
end $$;

create or replace function public.work_act(p_job uuid, p_action text, p_value int default null)
returns void language plpgsql security definer set search_path = public as $$
declare j public.work_jobs; me uuid := auth.uid(); desk boolean := public.cvn_is_desk(); t public.work_time;
begin
  if not public.work_team() then raise exception 'Not allowed'; end if;
  select * into j from public.work_jobs where id = p_job for update;
  if j.id is null then raise exception 'That project is gone. Refresh the page.'; end if;
  if p_action = 'start' then
    if j.status <> 'waiting' then raise exception 'This project already started.'; end if;
    perform pg_advisory_xact_lock(hashtext('work_start')); -- two people cannot take the last place at once
    if public.work_used() >= public.work_setting('weekly_limit') then
      raise exception 'This week is full at % projects. Finish one or wait for Monday.', public.work_setting('weekly_limit'); end if;
    update public.work_jobs set status = 'active', started_at = now(), lead_id = coalesce(lead_id, me) where id = j.id;
  elsif p_action = 'timer_on' then
    if j.status <> 'active' then raise exception 'Start the project first.'; end if;
    update public.work_time set minutes = least(1440, round(extract(epoch from now() - started_at) / 60)) where user_id = me and minutes is null;
    insert into public.work_time (job_id, user_id) values (j.id, me);
  elsif p_action = 'timer_off' then
    -- p_value: the real minutes, when someone forgot to stop the timer.
    select * into t from public.work_time where user_id = me and job_id = j.id and minutes is null;
    if t.id is null then raise exception 'Your timer is not running on this project.'; end if;
    update public.work_time set minutes = least(1440, greatest(0, least(coalesce(p_value, 1440), round(extract(epoch from now() - t.started_at) / 60)))) where id = t.id;
  elsif p_action = 'add_minutes' then
    if j.status not in ('active', 'done') or p_value not between 1 and 1440 then raise exception 'Enter 1 to 1440 minutes on a started project.'; end if;
    insert into public.work_time (job_id, user_id, minutes) values (j.id, me, p_value);
  elsif not desk and j.lead_id is distinct from me then
    raise exception 'Only the person leading this project, the Owner or Admin can do that.';
  elsif p_action = 'replied' then update public.work_jobs set replied_at = now() where id = j.id;
  elsif p_action = 'finish' then
    if j.status <> 'active' then raise exception 'This project is not open.'; end if;
    update public.work_time set minutes = least(1440, round(extract(epoch from now() - started_at) / 60)) where job_id = j.id and minutes is null;
    update public.work_jobs set status = 'done', finished_at = now() where id = j.id;
  elsif not desk then raise exception 'Only the Owner or Admin can do that.';
  elsif p_action = 'priority' then update public.work_jobs set priority = p_value where id = j.id;
  elsif p_action = 'cancel' then
    update public.work_time set minutes = least(1440, round(extract(epoch from now() - started_at) / 60)) where job_id = j.id and minutes is null;
    update public.work_jobs set status = 'cancelled' where id = j.id;
  else raise exception 'Unknown action'; end if;
end $$;

create or replace function public.work_set_limit(p_limit int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.cvn_is_desk() then raise exception 'Only the Owner or Admin can change the limit.'; end if;
  if p_limit not between 1 and 200 then raise exception 'Choose 1 to 200 projects a week.'; end if;
  update public.cvn_settings set value = value || jsonb_build_object('weekly_limit', p_limit), updated_at = now(), updated_by = auth.uid() where key = 'workload';
end $$;

-- Usual hours for each service: the middle value of finished, timed projects. Used once three are finished.
create or replace function public.work_usual()
returns table (service text, finished int, hours numeric, days numeric)
language sql stable security definer set search_path = public as $$
  select j.service, count(*)::int, round((percentile_cont(0.5) within group (order by t.h))::numeric, 1),
    round((percentile_cont(0.5) within group (order by extract(epoch from j.finished_at - j.started_at) / 86400))::numeric, 1)
  from public.work_jobs j join lateral (select sum(minutes) / 60.0 h from public.work_time where job_id = j.id) t on t.h > 0
  where j.status = 'done' group by 1 $$;

create or replace function public.work_board()
returns table (id uuid, service text, detail text, customer text, email text, phone text, priority int, code text, status text, lead text, mine boolean,
  reply_by date, replied boolean, promised_week date, week date, started_at timestamptz, finished_at timestamptz, hours numeric, running_since timestamptz, usual_hours numeric)
language sql stable security definer set search_path = public as $$
  with line as (select w.id, row_number() over (order by w.priority desc, w.created_at, w.id)::int place from public.work_jobs w where w.status = 'waiting')
  select j.id, j.service, j.detail, j.customer,
    case when public.cvn_is_desk() or j.lead_id = auth.uid() then j.email end, case when public.cvn_is_desk() or j.lead_id = auth.uid() then j.phone end,
    j.priority, j.code, j.status, p.professional_name, j.lead_id is not distinct from auth.uid(), j.reply_by, j.replied_at is not null, j.promised_week,
    case when j.status = 'waiting' then public.work_week_for(l.place) end, j.started_at, j.finished_at,
    round(coalesce((select sum(coalesce(t.minutes, least(1440, extract(epoch from now() - t.started_at) / 60))) from public.work_time t where t.job_id = j.id), 0)::numeric / 60, 1),
    (select t.started_at from public.work_time t where t.job_id = j.id and t.user_id = auth.uid() and t.minutes is null),
    (select u.hours from public.work_usual() u where u.service = j.service and u.finished >= 3)
  from public.work_jobs j left join line l on l.id = j.id left join public.profiles p on p.id = j.lead_id
  where public.work_team() and (j.status in ('waiting', 'active') or (j.status = 'done' and j.finished_at > now() - interval '14 days'))
  order by case j.status when 'active' then 0 when 'waiting' then 1 else 2 end, l.place, j.started_at, j.finished_at desc $$;

-- The firm's rhythm over the last four full weeks, and whether the limit should move.
create or replace function public.work_rhythm()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare lim int := public.work_setting('weekly_limit'); m date := public.work_monday(); weeks jsonb; a jsonb; b jsonb; usual numeric; timed int; clocked numeric; fit int; slow int; to_limit int; why text;
begin
  if not public.work_team() then raise exception 'Not allowed'; end if;
  select jsonb_agg(jsonb_build_object('week', w.d,
      'started', (select count(*) from public.work_jobs where status in ('active', 'done') and public.work_monday(started_at) = w.d),
      'finished', (select count(*) from public.work_jobs where status = 'done' and public.work_monday(finished_at) = w.d),
      'project_hours', (select round(coalesce(sum(minutes), 0) / 60.0, 1) from public.work_time where public.work_monday(started_at) = w.d),
      'clocked_hours', (select round(coalesce(sum(greatest(0, extract(epoch from clock_out - clock_in) / 3600 - break_minutes / 60.0)), 0)::numeric, 1)
        from public.sow_time_entries where clock_out is not null and status <> 'rejected' and public.work_monday(clock_in) = w.d)) order by w.d desc)
    into weeks from (select m - 7 * g d from generate_series(1, 4) g) w;
  a := weeks -> 0; b := weeks -> 1;
  select count(*), percentile_cont(0.5) within group (order by h) into timed, usual from (
    select (select sum(minutes) / 60.0 from public.work_time where job_id = j.id) h from public.work_jobs j where status = 'done') x where h > 0;
  select avg(nullif((x ->> 'clocked_hours')::numeric, 0)) into clocked from jsonb_array_elements(weeks) x;
  if timed >= 5 and clocked > 0 and usual > 0 then fit := floor(clocked / usual); end if;
  select count(*) into slow from public.work_jobs where status = 'active' and started_at < now() - interval '14 days';

  if (a ->> 'finished')::int >= lim and (b ->> 'finished')::int >= lim then
    if slow > 0 then why := format('You are hitting your limit, but %s open for over two weeks. Finish %s before adding more.', case when slow = 1 then '1 project has been' else slow || ' projects have been' end, case when slow = 1 then 'it' else 'them' end);
    elsif fit is not null and fit <= lim then why := format('You are hitting your limit, but the hours clocked only cover about %s projects a week. More people or more hours come first.', fit);
    else to_limit := lim + 1; why := format('You finished %s and %s projects in the last two weeks with a limit of %s. You are ready for %s.', b ->> 'finished', a ->> 'finished', lim, lim + 1); end if;
  elsif lim > 1 and (a ->> 'started')::int >= lim and (b ->> 'started')::int >= lim and greatest((a ->> 'finished')::int, (b ->> 'finished')::int) < lim * 0.6 then
    to_limit := greatest(1, lim - 2, (a ->> 'finished')::int, (b ->> 'finished')::int); -- ease down, never a sudden drop
    why := format('Work is piling up: %s and %s finished in the last two weeks with a limit of %s. Slow down to %s and build back up.', b ->> 'finished', a ->> 'finished', lim, to_limit);
  elsif not exists (select 1 from public.work_jobs where status in ('active', 'done') and public.work_monday(started_at) <= m - 14) then
    why := 'Learning your rhythm. It needs two full weeks of projects before it suggests a change.';
  else why := format('Stay at %s. Finish %s a week, two weeks in a row, to earn the next step.', lim, lim); end if;
  return jsonb_build_object('limit', lim, 'used', public.work_used(), 'waiting', (select count(*) from public.work_jobs where status = 'waiting'),
    'weeks', weeks, 'suggest', to_limit, 'why', why, 'usual_hours', round(usual, 1), 'hours_fit', fit,
    'services', coalesce((select jsonb_agg(to_jsonb(u) order by u.finished desc) from public.work_usual() u), '[]'));
end $$;

-- Only the two website functions are open to visitors.
do $$ declare f record; begin
  for f in select oid::regprocedure s, proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'work\_%' and proname in
    ('work_team','work_today','work_monday','work_setting','work_reply_date','work_used','work_week_for','work_outlook','work_order','work_add','work_act','work_set_limit','work_usual','work_board','work_rhythm') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.proname in ('work_outlook', 'work_order') then execute format('grant execute on function %s to anon, authenticated', f.s);
    elsif f.proname in ('work_team', 'work_add', 'work_act', 'work_set_limit', 'work_board', 'work_rhythm') then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop;
end $$;
