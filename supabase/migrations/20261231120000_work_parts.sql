-- Client work split into parts (logo, voiceover, front end, ...), each picked up by the person who wants it.
-- 1. What the client wants is written down and confirmed first. Only then can anyone decide how a task gets made or finish it.
-- 2. The team sees open tasks and says "I want this". The project lead or the desk assigns it, which adds that person to the project.
-- 3. Events: any teammate can take an open task. Once taken, only that person or the desk checks it off.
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

create table if not exists public.project_task_wants (
  task_id uuid not null references public.project_tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

-- The people doing the work: the desk, the lead and project members. Not the client.
create or replace function public.prj_on_team(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.prj_can_manage(p_project) or (public.prj_can_see(p_project)
    and not exists (select 1 from public.projects p where p.id = p_project and p.client_id = auth.uid()));
$$;

alter table public.project_tasks enable row level security;
alter table public.project_task_wants enable row level security;
drop policy if exists project_tasks_read on public.project_tasks;
create policy project_tasks_read on public.project_tasks for select to authenticated using (public.prj_on_team(project_id));
drop policy if exists project_tasks_manage on public.project_tasks;
create policy project_tasks_manage on public.project_tasks for all to authenticated using (public.prj_can_manage(project_id)) with check (public.prj_can_manage(project_id));
drop policy if exists project_task_wants_read on public.project_task_wants;
create policy project_task_wants_read on public.project_task_wants for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.project_tasks t where t.id = task_id and public.prj_can_manage(t.project_id)));
revoke all on public.project_tasks, public.project_task_wants from anon, authenticated;
grant select, insert, update, delete on public.project_tasks to authenticated;
grant select on public.project_task_wants to authenticated;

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

-- Open tasks the whole team can ask for. No client name, messages, files or invoices.
create or replace function public.prj_open_tasks()
returns table (id uuid, project text, area text, part text, title text, due_date date, i_want boolean)
language sql stable security definer set search_path = public as $$
  select t.id, p.title, t.area, t.part, t.title, p.due_date,
    exists (select 1 from public.project_task_wants w where w.task_id = t.id and w.user_id = auth.uid())
  from public.project_tasks t join public.projects p on p.id = t.project_id
  where public.cvn_is_team() and t.assignee is null and t.done_at is null
    and p.status not in ('delivered', 'cancelled', 'on_hold') and p.client_id is distinct from auth.uid()
  order by t.area, t.part, p.title, t.position;
$$;

create or replace function public.prj_task_want(p_task uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare t public.project_tasks; pr public.projects; who text; n int;
begin
  if not public.cvn_is_team() then raise exception 'Only the team can pick up work'; end if;
  if not p_on then delete from public.project_task_wants where task_id = p_task and user_id = auth.uid(); return; end if;
  if not exists (select 1 from public.prj_open_tasks() o where o.id = p_task) then raise exception 'That task is already taken'; end if;
  select * into t from public.project_tasks where id = p_task;
  select * into pr from public.projects where id = t.project_id;
  insert into public.project_task_wants (task_id, user_id) values (p_task, auth.uid()) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return; end if;
  select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, title, body, link)
    select x.id, 'project', who || ' wants a task', t.part || ': ' || t.title || ' · ' || pr.title, '/projects/' || pr.id || '#work'
    from public.profiles x where x.status = 'approved' and x.id <> auth.uid()
      and (x.id = pr.lead_id or (pr.lead_id is null and x.account_type in ('owner', 'admin', 'admin_assistant')));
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
      values (p_user, 'project', 'You have a task', t.part || ': ' || t.title || ' · ' || pr.title, '/projects/' || pr.id || '#work');
    end if;
  end if;
  update public.project_tasks set assignee = p_user, assigned_at = case when p_user is not null then now() end where id = p_task;
end $$;

create or replace function public.prj_task_check(p_task uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
declare t public.project_tasks;
begin
  select * into t from public.project_tasks where id = p_task;
  if t.id is null or not (public.prj_can_manage(t.project_id) or (t.assignee = auth.uid() and public.prj_on_team(t.project_id))) then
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

do $$ declare f text; begin
  foreach f in array array['prj_on_team(uuid)', 'prj_confirm_wants(uuid, text)', 'prj_open_tasks()', 'prj_team(uuid)', 'prj_task_want(uuid, boolean)', 'prj_task_assign(uuid, uuid)',
    'prj_task_check(uuid, boolean)', 'event_take(uuid, boolean)', 'event_people(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function public.prj_wants_reset(), public.prj_task_guard() from public, anon, authenticated;

drop trigger if exists zz_audit on public.project_tasks;
create trigger zz_audit after insert or update or delete on public.project_tasks for each row execute function public.cvn_audit_row();
