-- Firm events: one shared checklist per event, with a part for every department and role.
-- The whole team (Residents, staff and the desk) can see it. The task's department, the person it is assigned to, or the desk checks it off.
-- The tasks themselves are loaded privately and are not in this public repo.

create table if not exists public.cvn_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  summary text,
  event_date date,
  venue text,
  plan_url text check (plan_url is null or plan_url ~ '^https://'),
  status text not null default 'planning' check (status in ('planning', 'ready', 'done', 'cancelled')),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.cvn_event_tasks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.cvn_events (id) on delete cascade,
  position int not null default 0,
  phase text not null,
  title text not null check (length(trim(title)) > 0),
  detail text,
  department text,                       -- null = everyone on the team
  role text,                             -- the primary position that leads it
  one_time boolean not null default false, -- done once for the series, not carried into the next event
  assignee uuid references public.profiles (id) on delete set null,
  done_at timestamptz,
  done_by uuid references public.profiles (id) on delete set null
);
create index if not exists cvn_event_tasks_event on public.cvn_event_tasks (event_id, position);

-- Each person confirms they know their part.
create table if not exists public.cvn_event_ready (
  event_id uuid not null references public.cvn_events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  ready_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.cvn_events enable row level security;
alter table public.cvn_event_tasks enable row level security;
alter table public.cvn_event_ready enable row level security;

drop policy if exists cvn_events_read on public.cvn_events;
create policy cvn_events_read on public.cvn_events for select to authenticated using (public.cvn_is_team());
drop policy if exists cvn_events_desk on public.cvn_events;
create policy cvn_events_desk on public.cvn_events for all to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());
drop policy if exists cvn_event_tasks_read on public.cvn_event_tasks;
create policy cvn_event_tasks_read on public.cvn_event_tasks for select to authenticated using (public.cvn_is_team());
drop policy if exists cvn_event_tasks_desk on public.cvn_event_tasks;
create policy cvn_event_tasks_desk on public.cvn_event_tasks for all to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());
drop policy if exists cvn_event_ready_read on public.cvn_event_ready;
create policy cvn_event_ready_read on public.cvn_event_ready for select to authenticated using (user_id = auth.uid() or public.cvn_is_desk());
drop policy if exists cvn_event_ready_add on public.cvn_event_ready;
create policy cvn_event_ready_add on public.cvn_event_ready for insert to authenticated with check (user_id = auth.uid() and public.cvn_is_team());
drop policy if exists cvn_event_ready_del on public.cvn_event_ready;
create policy cvn_event_ready_del on public.cvn_event_ready for delete to authenticated using (user_id = auth.uid());

revoke all on public.cvn_events, public.cvn_event_tasks, public.cvn_event_ready from anon;
grant select, insert, update, delete on public.cvn_events, public.cvn_event_tasks to authenticated;
grant select, insert, delete on public.cvn_event_ready to authenticated;

create or replace function public.event_can_check(p_task uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_team() and exists (
    select 1 from public.cvn_event_tasks t where t.id = p_task
      and (public.cvn_is_desk() or t.assignee = auth.uid() or t.department is null or public.cvn_in_department(t.department)));
$$;

create or replace function public.event_check(p_task uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.event_can_check(p_task) then raise exception 'Only this department, the person assigned or the desk can check this off'; end if;
  update public.cvn_event_tasks
    set done_at = case when p_done then now() end, done_by = case when p_done then auth.uid() end
    where id = p_task;
end $$;

-- Start the next event from this one: same checklist, unchecked, without the one-time setup tasks.
create or replace function public.event_repeat(p_event uuid, p_title text, p_date date)
returns uuid language plpgsql security definer set search_path = public as $$
declare n uuid;
begin
  if not public.cvn_is_desk() then raise exception 'Only the desk can start an event'; end if;
  insert into public.cvn_events (title, summary, event_date, venue, plan_url)
    select coalesce(nullif(trim(p_title), ''), title), summary, p_date, venue, plan_url from public.cvn_events where id = p_event
    returning id into n;
  if n is null then raise exception 'Event not found'; end if;
  insert into public.cvn_event_tasks (event_id, position, phase, title, detail, department, role)
    select n, position, phase, title, detail, department, role from public.cvn_event_tasks where event_id = p_event and not one_time;
  return n;
end $$;

revoke execute on function public.event_can_check(uuid), public.event_check(uuid, boolean), public.event_repeat(uuid, text, date) from public, anon;
grant execute on function public.event_can_check(uuid), public.event_check(uuid, boolean), public.event_repeat(uuid, text, date) to authenticated;

drop trigger if exists zz_audit on public.cvn_events;
create trigger zz_audit after insert or update or delete on public.cvn_events for each row execute function public.cvn_audit_row();
drop trigger if exists zz_audit on public.cvn_event_tasks;
create trigger zz_audit after insert or update or delete on public.cvn_event_tasks for each row execute function public.cvn_audit_row();
