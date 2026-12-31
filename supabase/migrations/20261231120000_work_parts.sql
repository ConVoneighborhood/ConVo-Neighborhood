-- Assignments: one moving feed of everything that needs doing, and each person's own workstation of what they took.
-- 1. The desk posts assignments (once, weekly, monthly or yearly) to the feed or straight to a person. Repeating ones post themselves.
-- 2. The feed also carries open tasks from client projects and firm events. Any teammate takes what they want; it is then theirs.
-- 3. Client work is split into parts (logo, voiceover, front end, ...). What the client wants is confirmed before anyone chooses
--    how a task gets made or finishes it. Taking a client task does not open the client's messages, files or invoices.
-- Clients never see these tables; they keep following status, updates and messages.

alter table public.projects
  add column if not exists client_wants text,
  add column if not exists wants_confirmed_at timestamptz,
  add column if not exists wants_confirmed_by uuid references public.profiles (id) on delete set null;

create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  area text not null,                    -- Branding, Website, ...
  part text not null,                    -- Logo building, Front end, ...
  title text not null check (length(trim(title)) > 0),
  position int not null default 0,
  made_by text check (made_by in ('team', 'freelancer', 'ai_mockup', 'ai_then_freelancer')),
  assignee uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz,
  done_at timestamptz,
  done_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists project_tasks_project on public.project_tasks (project_id, position);

-- The people doing the work: the desk, the lead and project members. Not the client.
create or replace function public.prj_on_team(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.prj_can_manage(p_project) or (public.prj_can_see(p_project)
    and not exists (select 1 from public.projects p where p.id = p_project and p.client_id = auth.uid()));
$$;

alter table public.project_tasks enable row level security;
drop policy if exists project_tasks_read on public.project_tasks;
create policy project_tasks_read on public.project_tasks for select to authenticated using (assignee = auth.uid() or public.prj_on_team(project_id));
drop policy if exists project_tasks_manage on public.project_tasks;
create policy project_tasks_manage on public.project_tasks for all to authenticated using (public.prj_can_manage(project_id)) with check (public.prj_can_manage(project_id));
revoke all on public.project_tasks from anon, authenticated;
grant select, insert, update, delete on public.project_tasks to authenticated;

-- Changing what the client wants means confirming it again.
create or replace function public.prj_wants_reset()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.client_wants is distinct from old.client_wants then new.wants_confirmed_at := null; new.wants_confirmed_by := null; end if;
  return new;
end $$;
drop trigger if exists prj_wants_reset on public.projects;
create trigger prj_wants_reset before update on public.projects for each row execute function public.prj_wants_reset();

create or replace function public.prj_task_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.made_by is not null and (tg_op = 'INSERT' or new.made_by is distinct from old.made_by)
      or new.done_at is not null and (tg_op = 'INSERT' or old.done_at is null))
     and not exists (select 1 from public.projects where id = new.project_id and wants_confirmed_at is not null) then
    raise exception 'First confirm what the client wants';
  end if;
  return new;
end $$;
drop trigger if exists prj_task_guard on public.project_tasks;
create trigger prj_task_guard before insert or update on public.project_tasks for each row execute function public.prj_task_guard();

create or replace function public.prj_confirm_wants(p_project uuid, p_wants text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.prj_can_manage(p_project) then raise exception 'Only the project lead or the desk can confirm this'; end if;
  if coalesce(trim(p_wants), '') = '' then raise exception 'Write what the client wants first'; end if;
  update public.projects set client_wants = trim(p_wants), updated_at = now() where id = p_project;
  update public.projects set wants_confirmed_at = now(), wants_confirmed_by = auth.uid() where id = p_project;
end $$;

create or replace function public.prj_task_assign(p_task uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t public.project_tasks; pr public.projects;
begin
  select * into t from public.project_tasks where id = p_task;
  if t.id is null or not public.prj_can_manage(t.project_id) then raise exception 'Only the project lead or the desk can assign this'; end if;
  select * into pr from public.projects where id = t.project_id;
  if p_user is not null then
    if not public.cvn_is_team(p_user) then raise exception 'Pick someone on the team'; end if;
    if p_user = pr.client_id then raise exception 'The client cannot be assigned their own project'; end if;
    if p_user is distinct from pr.lead_id then
      insert into public.project_members (project_id, user_id, role) values (pr.id, p_user, 'resident') on conflict do nothing;
    end if;
    if p_user <> auth.uid() and p_user is distinct from t.assignee then
      insert into public.notifications (user_id, kind, title, body, link)
      values (p_user, 'project', 'You have an assignment', t.part || ': ' || t.title || ' · ' || pr.title, '/assignments');
    end if;
  end if;
  update public.project_tasks set assignee = p_user, assigned_at = case when p_user is not null then now() end where id = p_task;
end $$;

create or replace function public.prj_task_check(p_task uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
declare t public.project_tasks;
begin
  select * into t from public.project_tasks where id = p_task;
  if t.id is null or not (public.prj_can_manage(t.project_id) or t.assignee = auth.uid()) then
    raise exception 'Only the person assigned, the project lead or the desk can check this off';
  end if;
  update public.project_tasks set done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end where id = p_task;
end $$;

-- Who can be given a task, for the lead or the desk.
create or replace function public.prj_team(p_project uuid)
returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.professional_name, split_part(p.email, '@', 1)) from public.profiles p
  where public.prj_can_manage(p_project) and public.cvn_is_team(p.id)
    and p.id is distinct from (select client_id from public.projects where id = p_project)
  order by 2;
$$;

-- Events ----------------------------------------------------------------------
create or replace function public.event_can_check(p_task uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_team() and exists (
    select 1 from public.cvn_event_tasks t where t.id = p_task and (public.cvn_is_desk() or t.assignee = auth.uid()));
$$;

create or replace function public.event_check(p_task uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.event_can_check(p_task) then raise exception 'Take this task first. Only the person who has it or the desk can check it off'; end if;
  update public.cvn_event_tasks
    set done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end
    where id = p_task;
end $$;

create or replace function public.event_take(p_task uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.cvn_is_team() then raise exception 'Only the team can take tasks'; end if;
  if p_on then
    update public.cvn_event_tasks set assignee = auth.uid() where id = p_task and assignee is null and done_at is null;
    if not found then raise exception 'Someone already has that task'; end if;
  else
    update public.cvn_event_tasks set assignee = null where id = p_task and done_at is null and (assignee = auth.uid() or public.cvn_is_desk());
    if not found then raise exception 'Only the person who has it or the desk can release it'; end if;
  end if;
end $$;

-- Names of the people holding tasks on an event, for the team.
create or replace function public.event_people(p_event uuid)
returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  select distinct p.id, coalesce(p.professional_name, split_part(p.email, '@', 1))
  from public.cvn_event_tasks t join public.profiles p on p.id = t.assignee where t.event_id = p_event and public.cvn_is_team();
$$;


-- Assignments ------------------------------------------------------------------
create table if not exists public.cvn_assignments (
  id uuid primary key default gen_random_uuid(),
  series uuid not null default gen_random_uuid(),   -- the same for every posting of a repeating assignment
  title text not null check (length(trim(title)) > 0),
  detail text,
  area text not null default 'General',
  repeat text not null default 'once' check (repeat in ('once', 'weekly', 'monthly', 'yearly')),
  due_date date,
  link text check (link is null or link ~ '^(https://|/)'),
  assignee uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz,
  done_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  posted_at timestamptz not null default now()
);
create index if not exists cvn_assignments_open on public.cvn_assignments (posted_at desc) where assignee is null;
create index if not exists cvn_assignments_mine on public.cvn_assignments (assignee);
create index if not exists cvn_assignments_series on public.cvn_assignments (series, posted_at desc);
alter table public.cvn_assignments enable row level security;
drop policy if exists cvn_assignments_read on public.cvn_assignments;
create policy cvn_assignments_read on public.cvn_assignments for select to authenticated using (assignee = auth.uid() or public.cvn_is_team());
drop policy if exists cvn_assignments_desk on public.cvn_assignments;
create policy cvn_assignments_desk on public.cvn_assignments for all to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());
revoke all on public.cvn_assignments from anon, authenticated;
grant select, insert, update, delete on public.cvn_assignments to authenticated;
drop trigger if exists zz_audit on public.cvn_assignments;
create trigger zz_audit after insert or update or delete on public.cvn_assignments for each row execute function public.cvn_audit_row();

-- Repeating assignments post themselves once per week, month or year (Central time). One nobody took moves back to the top instead of doubling.
create or replace function public.assign_roll()
returns void language plpgsql security definer set search_path = public as $$
declare a public.cvn_assignments; per text;
begin
  if not pg_try_advisory_xact_lock(hashtext('assign_roll')) then return; end if;
  for a in select distinct on (series) * from public.cvn_assignments order by series, posted_at desc loop
    continue when a.repeat = 'once';
    per := case a.repeat when 'weekly' then 'week' when 'monthly' then 'month' else 'year' end;
    continue when date_trunc(per, a.posted_at at time zone 'America/Chicago') >= date_trunc(per, now() at time zone 'America/Chicago');
    if a.assignee is null and a.done_at is null then
      update public.cvn_assignments set posted_at = now(), due_date = (due_date + ('1 ' || per)::interval)::date where id = a.id;
    else
      insert into public.cvn_assignments (series, title, detail, area, repeat, due_date, link, created_by)
      values (a.series, a.title, a.detail, a.area, a.repeat, (a.due_date + ('1 ' || per)::interval)::date, a.link, a.created_by);
    end if;
  end loop;
end $$;

-- Everything open, newest first: firm assignments, client tasks (no client name) and event tasks.
create or replace function public.assign_feed()
returns table (source text, id uuid, title text, detail text, area text, part text, context text, repeat text, due_date date, link text, posted_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.cvn_is_team() then return; end if;
  perform public.assign_roll();
  return query
    select 'firm'::text, a.id, a.title, a.detail, a.area, null::text, null::text, a.repeat, a.due_date, a.link, a.posted_at
      from public.cvn_assignments a where a.assignee is null and a.done_at is null
    union all
    select 'project', t.id, t.title, null, t.area, t.part, p.title, 'once', p.due_date, null, t.created_at
      from public.project_tasks t join public.projects p on p.id = t.project_id
      where t.assignee is null and t.done_at is null and p.status not in ('delivered', 'cancelled', 'on_hold')
    union all
    select 'event', t.id, t.title, t.detail, coalesce(t.department, 'Everyone'), null, e.title, 'once', e.event_date, null, e.created_at
      from public.cvn_event_tasks t join public.cvn_events e on e.id = t.event_id
      where t.assignee is null and t.done_at is null and e.status in ('planning', 'ready')
    order by 11 desc, 5, 3;
end $$;

-- My workstation: what I took or was given, and what I finished in the last 14 days.
create or replace function public.assign_mine()
returns table (source text, id uuid, title text, detail text, area text, part text, context text, repeat text, due_date date, link text, done_at timestamptz, brief text, made_by text, waiting boolean)
language sql stable security definer set search_path = public as $$
  select 'firm'::text, a.id, a.title, a.detail, a.area, null::text, null::text, a.repeat, a.due_date, a.link, a.done_at, null::text, null::text, false
    from public.cvn_assignments a where a.assignee = auth.uid() and (a.done_at is null or a.done_at > now() - interval '14 days')
  union all
  select 'project', t.id, t.title, null, t.area, t.part, p.title, 'once', p.due_date, null, t.done_at, p.client_wants, t.made_by, p.wants_confirmed_at is null
    from public.project_tasks t join public.projects p on p.id = t.project_id
    where t.assignee = auth.uid() and (t.done_at is null or t.done_at > now() - interval '14 days')
  union all
  select 'event', t.id, t.title, t.detail, coalesce(t.department, 'Everyone'), null, e.title, 'once', e.event_date, '/event-checklist?id=' || e.id, t.done_at, null, null, false
    from public.cvn_event_tasks t join public.cvn_events e on e.id = t.event_id
    where t.assignee = auth.uid() and (t.done_at is null or t.done_at > now() - interval '14 days')
  order by 11 nulls first, 9 nulls last, 3;
$$;

-- Take one or many: [{"source":"firm","id":"..."}]. Returns how many were still free.
create or replace function public.assign_take(p_items jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare x record; n int := 0; k int; me text; pr public.projects;
begin
  if not public.cvn_is_team() then raise exception 'Only the team can take assignments'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 then raise exception 'Too many at once'; end if;
  select coalesce(professional_name, email) into me from public.profiles where id = auth.uid();
  for x in select distinct on (i.id) i.source, i.id from jsonb_to_recordset(p_items) as i(source text, id uuid) loop
    k := 0;
    if x.source = 'firm' then
      update public.cvn_assignments set assignee = auth.uid(), assigned_at = now() where id = x.id and assignee is null and done_at is null;
      get diagnostics k = row_count;
    elsif x.source = 'event' then
      update public.cvn_event_tasks set assignee = auth.uid() where id = x.id and assignee is null and done_at is null;
      get diagnostics k = row_count;
    elsif x.source = 'project' then
      update public.project_tasks t set assignee = auth.uid(), assigned_at = now() from public.projects p
        where t.id = x.id and p.id = t.project_id and p.status not in ('delivered', 'cancelled', 'on_hold') and t.assignee is null and t.done_at is null;
      get diagnostics k = row_count;
      if k > 0 then
        select p.* into pr from public.projects p join public.project_tasks t on t.project_id = p.id where t.id = x.id;
        insert into public.notifications (user_id, kind, title, body, link)
          select pr.lead_id, 'project', me || ' took a task', (select part || ': ' || title from public.project_tasks where id = x.id) || ' · ' || pr.title, '/projects/' || pr.id || '#work'
          where pr.lead_id is not null and pr.lead_id <> auth.uid();
      end if;
    end if;
    n := n + k;
  end loop;
  return n;
end $$;

create or replace function public.assign_release(p_source text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare k int := 0;
begin
  if p_source = 'firm' then update public.cvn_assignments set assignee = null, assigned_at = null where id = p_id and done_at is null and (assignee = auth.uid() or public.cvn_is_desk());
  elsif p_source = 'event' then update public.cvn_event_tasks set assignee = null where id = p_id and done_at is null and (assignee = auth.uid() or public.cvn_is_desk());
  elsif p_source = 'project' then update public.project_tasks set assignee = null, assigned_at = null where id = p_id and done_at is null and (assignee = auth.uid() or public.prj_can_manage(project_id));
  end if;
  get diagnostics k = row_count;
  if k = 0 then raise exception 'Only the person who has it or the desk can put it back'; end if;
end $$;

create or replace function public.assign_done(p_source text, p_id uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
declare a public.cvn_assignments;
begin
  if p_source = 'event' then perform public.event_check(p_id, p_done); return; end if;
  if p_source = 'project' then perform public.prj_task_check(p_id, p_done); return; end if;
  update public.cvn_assignments set done_at = case when p_done then now() end where id = p_id and (assignee = auth.uid() or public.cvn_is_desk()) returning * into a;
  if a.id is null then raise exception 'Only the person who has it or the desk can finish it'; end if;
  if p_done and a.created_by is not null and a.created_by <> auth.uid() then
    insert into public.notifications (user_id, kind, title, body, link)
      select a.created_by, 'project', coalesce(professional_name, email) || ' finished an assignment', a.title, '/assignments' from public.profiles where id = auth.uid();
  end if;
end $$;

-- Post to the feed (p_people empty) or straight to people: each gets their own copy.
create or replace function public.assign_post(p_title text, p_detail text, p_area text, p_repeat text, p_due date, p_link text, p_people uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare u uuid; n int := 0;
begin
  if not public.cvn_is_desk() then raise exception 'Only the desk can post assignments'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Give the assignment a name'; end if;
  if coalesce(array_length(p_people, 1), 0) = 0 then
    insert into public.cvn_assignments (title, detail, area, repeat, due_date, link)
    values (trim(p_title), nullif(trim(p_detail), ''), coalesce(nullif(trim(p_area), ''), 'General'), coalesce(p_repeat, 'once'), p_due, nullif(trim(p_link), ''));
    return 1;
  end if;
  foreach u in array p_people loop
    if not exists (select 1 from public.profiles where id = u and status = 'approved') then raise exception 'That account is not approved'; end if;
    insert into public.cvn_assignments (title, detail, area, repeat, due_date, link, assignee, assigned_at)
    values (trim(p_title), nullif(trim(p_detail), ''), coalesce(nullif(trim(p_area), ''), 'General'), 'once', p_due, nullif(trim(p_link), ''), u, now());
    if u <> auth.uid() then
      insert into public.notifications (user_id, kind, title, body, link) values (u, 'project', 'You have an assignment', trim(p_title), '/assignments');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- For the desk: who has what, across all three.
create or replace function public.assign_desk()
returns table (source text, id uuid, title text, area text, context text, repeat text, due_date date, who text, done_at timestamptz)
language sql stable security definer set search_path = public as $$
  select x.source, x.id, x.title, x.area, x.context, x.repeat, x.due_date, coalesce(p.professional_name, split_part(p.email, '@', 1)), x.done_at from (
    select 'firm'::text source, a.id, a.title, a.area, null::text context, a.repeat, a.due_date, a.assignee, a.done_at from public.cvn_assignments a
    union all select 'project', t.id, t.title, t.area, p.title, 'once', p.due_date, t.assignee, t.done_at from public.project_tasks t join public.projects p on p.id = t.project_id
    union all select 'event', t.id, t.title, coalesce(t.department, 'Everyone'), e.title, 'once', e.event_date, t.assignee, t.done_at from public.cvn_event_tasks t join public.cvn_events e on e.id = t.event_id
  ) x join public.profiles p on p.id = x.assignee
  where public.cvn_is_desk() and (x.done_at is null or x.done_at > now() - interval '14 days')
  order by x.done_at nulls first, 8, x.due_date nulls last;
$$;

do $$ declare f text; begin
  foreach f in array array['assign_feed()', 'assign_mine()', 'assign_take(jsonb)', 'assign_release(text, uuid)', 'assign_done(text, uuid, boolean)',
    'assign_post(text, text, text, text, date, text, uuid[])', 'assign_desk()', 'prj_on_team(uuid)', 'prj_confirm_wants(uuid, text)', 'prj_team(uuid)', 'prj_task_assign(uuid, uuid)',
    'prj_task_check(uuid, boolean)', 'event_take(uuid, boolean)', 'event_people(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function public.prj_wants_reset(), public.prj_task_guard(), public.assign_roll() from public, anon, authenticated;

drop trigger if exists zz_audit on public.project_tasks;
create trigger zz_audit after insert or update or delete on public.project_tasks for each row execute function public.cvn_audit_row();
