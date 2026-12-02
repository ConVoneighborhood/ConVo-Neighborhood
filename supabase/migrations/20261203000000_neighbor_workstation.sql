-- Neighbor workstation: projects, status updates, files (links), invoices, messages.
-- Neighbors see only their own projects. The desk (owner, admin, admin assistant, part owner)
-- sees everything; a project lead sees the projects they lead.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id) on delete cascade,
  lead_id uuid references public.profiles (id) on delete set null,
  title text not null,
  service text,
  description text,
  status text not null default 'intake' check (status in ('intake', 'planning', 'in_progress', 'review', 'delivered', 'on_hold', 'cancelled')),
  progress int not null default 0 check (progress between 0 and 100),
  start_date date,
  due_date date,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_client_idx on public.projects (client_id);
create index if not exists projects_lead_idx on public.projects (lead_id);

create table if not exists public.project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid references public.profiles (id) default auth.uid(),
  body text not null,
  status text,
  progress int,
  created_at timestamptz not null default now()
);

create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  added_by uuid references public.profiles (id) default auth.uid(),
  name text not null,
  url text not null check (url ~* '^https://'),
  note text,
  created_at timestamptz not null default now()
);

create sequence if not exists public.invoice_no_seq;
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text unique not null default ('CVN-INV-' || lpad(nextval('public.invoice_no_seq')::text, 4, '0')),
  client_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  description text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'USD',
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'void')),
  due_date date,
  pay_link text check (pay_link is null or pay_link ~* '^https://'),
  sent_at timestamptz,
  paid_at timestamptz,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists invoices_client_idx on public.invoices (client_id);

create table if not exists public.project_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) default auth.uid(),
  body text not null check (length(trim(body)) > 0 and length(body) <= 5000),
  created_at timestamptz not null default now()
);
create index if not exists project_messages_idx on public.project_messages (project_id, created_at);

-- Access helpers ---------------------------------------------------------------
create or replace function public.prj_can_manage(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_desk() or exists (
    select 1 from public.projects pr join public.profiles me on me.id = auth.uid()
    where pr.id = p_project and pr.lead_id = auth.uid() and me.status = 'approved');
$$;

create or replace function public.prj_can_see(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.prj_can_manage(p_project) or exists (
    select 1 from public.projects pr join public.profiles me on me.id = auth.uid()
    where pr.id = p_project and pr.client_id = auth.uid() and me.status = 'approved');
$$;

alter table public.projects enable row level security;
alter table public.project_updates enable row level security;
alter table public.project_files enable row level security;
alter table public.invoices enable row level security;
alter table public.project_messages enable row level security;

drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects for select to authenticated using (public.prj_can_see(id));
drop policy if exists projects_desk_insert on public.projects;
create policy projects_desk_insert on public.projects for insert to authenticated with check (public.cvn_is_desk());
drop policy if exists projects_manage_update on public.projects;
create policy projects_manage_update on public.projects for update to authenticated using (public.prj_can_manage(id)) with check (public.prj_can_manage(id));
drop policy if exists projects_desk_delete on public.projects;
create policy projects_desk_delete on public.projects for delete to authenticated using (public.cvn_is_desk());

drop policy if exists updates_read on public.project_updates;
create policy updates_read on public.project_updates for select to authenticated using (public.prj_can_see(project_id));

drop policy if exists files_read on public.project_files;
create policy files_read on public.project_files for select to authenticated using (public.prj_can_see(project_id));
drop policy if exists files_add on public.project_files;
create policy files_add on public.project_files for insert to authenticated with check (public.prj_can_see(project_id) and added_by = auth.uid());
drop policy if exists files_remove on public.project_files;
create policy files_remove on public.project_files for delete to authenticated using (added_by = auth.uid() or public.prj_can_manage(project_id));

drop policy if exists messages_read on public.project_messages;
create policy messages_read on public.project_messages for select to authenticated using (public.prj_can_see(project_id));
drop policy if exists messages_send on public.project_messages;
create policy messages_send on public.project_messages for insert to authenticated with check (public.prj_can_see(project_id) and sender_id = auth.uid());

-- Clients see their invoices once sent; drafts stay with the firm.
drop policy if exists invoices_read on public.invoices;
create policy invoices_read on public.invoices for select to authenticated using (
  public.cvn_is_desk()
  or (project_id is not null and public.prj_can_manage(project_id))
  or (client_id = auth.uid() and status <> 'draft'));

-- Write functions --------------------------------------------------------------
create or replace function public.prj_create(p_client uuid, p_title text, p_service text, p_description text,
  p_lead uuid, p_start date, p_due date)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not public.cvn_is_desk() then raise exception 'Only the desk can open projects'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Project needs a title'; end if;
  insert into public.projects (client_id, lead_id, title, service, description, start_date, due_date, created_by)
  values (p_client, p_lead, trim(p_title), nullif(trim(p_service), ''), nullif(trim(p_description), ''), p_start, p_due, auth.uid())
  returning id into v;
  insert into public.project_updates (project_id, author_id, body, status, progress) values (v, auth.uid(), 'Project opened.', 'intake', 0);
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_client, 'project', 'New project: ' || trim(p_title), 'Your project is open. Track status, files, invoices and messages here.', '/projects/' || v);
  if p_lead is not null and p_lead <> auth.uid() then
    insert into public.notifications (user_id, kind, title, link) values (p_lead, 'project', 'You are leading: ' || trim(p_title), '/projects/' || v);
  end if;
  return v;
end $$;

create or replace function public.prj_post_update(p_project uuid, p_body text, p_status text, p_progress int)
returns void language plpgsql security definer set search_path = public as $$
declare pr public.projects;
begin
  if not public.prj_can_manage(p_project) then raise exception 'Not allowed'; end if;
  select * into pr from public.projects where id = p_project;
  update public.projects set status = coalesce(p_status, status),
    progress = coalesce(least(greatest(p_progress, 0), 100), progress), updated_at = now()
  where id = p_project;
  insert into public.project_updates (project_id, author_id, body, status, progress)
  values (p_project, auth.uid(), coalesce(nullif(trim(p_body), ''), 'Status updated.'), p_status, p_progress);
  insert into public.notifications (user_id, kind, title, body, link)
  values (pr.client_id, 'project', 'Update on ' || pr.title, left(coalesce(nullif(trim(p_body), ''), 'Status updated.'), 200), '/projects/' || p_project);
end $$;

create or replace function public.prj_save_invoice(p_id uuid, p_client uuid, p_project uuid, p_description text,
  p_amount numeric, p_currency text, p_due date, p_pay_link text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid := p_id;
begin
  if not (public.cvn_is_desk() or (p_project is not null and public.prj_can_manage(p_project))) then raise exception 'Not allowed'; end if;
  if p_project is not null and not exists (select 1 from public.projects where id = p_project and client_id = p_client) then
    raise exception 'That project belongs to a different client';
  end if;
  if v is null then
    insert into public.invoices (client_id, project_id, description, amount, currency, due_date, pay_link, created_by)
    values (p_client, p_project, trim(p_description), p_amount, coalesce(nullif(p_currency, ''), 'USD'), p_due, nullif(trim(p_pay_link), ''), auth.uid())
    returning id into v;
  else
    update public.invoices set description = trim(p_description), amount = p_amount, currency = coalesce(nullif(p_currency, ''), currency),
      due_date = p_due, pay_link = nullif(trim(p_pay_link), '')
    where id = v and status in ('draft', 'sent');
  end if;
  return v;
end $$;

create or replace function public.prj_invoice_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare inv public.invoices;
begin
  select * into inv from public.invoices where id = p_id;
  if inv.id is null then raise exception 'Invoice not found'; end if;
  if not (public.cvn_is_desk() or (inv.project_id is not null and public.prj_can_manage(inv.project_id))) then raise exception 'Not allowed'; end if;
  if p_status not in ('sent', 'paid', 'void') then raise exception 'Unknown status'; end if;
  update public.invoices set status = p_status,
    sent_at = case when p_status = 'sent' then now() else sent_at end,
    paid_at = case when p_status = 'paid' then now() else null end
  where id = p_id;
  if p_status = 'sent' then
    insert into public.notifications (user_id, kind, title, body, link)
    values (inv.client_id, 'invoice', 'Invoice ' || inv.number || ' is ready', inv.currency || ' ' || to_char(inv.amount, 'FM999,999,990.00') || ' · ' || inv.description, '/invoices');
  elsif p_status = 'paid' then
    insert into public.notifications (user_id, kind, title, link) values (inv.client_id, 'invoice', 'Payment received for ' || inv.number || '. Thank you!', '/invoices');
    perform set_config('cvn.trusted', 'on', true);
    update public.profiles set paying = true where id = inv.client_id and not paying;
    perform set_config('cvn.trusted', 'off', true);
  end if;
end $$;

-- A message notifies the other side: the client, or the lead and the desk.
create or replace function public.notify_project_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare pr public.projects; who text;
begin
  select * into pr from public.projects where id = new.project_id;
  select coalesce(professional_name, email) into who from public.profiles where id = new.sender_id;
  if new.sender_id = pr.client_id then
    if pr.lead_id is not null then
      insert into public.notifications (user_id, kind, title, body, link)
      values (pr.lead_id, 'message', who || ' · ' || pr.title, left(new.body, 200), '/projects/' || pr.id);
    end if;
    insert into public.notifications (user_id, kind, title, body, link)
    select id, 'message', who || ' · ' || pr.title, left(new.body, 200), '/projects/' || pr.id
    from public.profiles where account_type in ('owner', 'admin', 'admin_assistant') and status = 'approved' and id is distinct from pr.lead_id;
  else
    insert into public.notifications (user_id, kind, title, body, link)
    values (pr.client_id, 'message', 'New message on ' || pr.title, left(new.body, 200), '/projects/' || pr.id);
  end if;
  return new;
end $$;
drop trigger if exists on_project_message on public.project_messages;
create trigger on_project_message after insert on public.project_messages for each row execute function public.notify_project_message();

revoke execute on function public.prj_create(uuid, text, text, text, uuid, date, date) from public, anon;
revoke execute on function public.prj_post_update(uuid, text, text, int) from public, anon;
revoke execute on function public.prj_save_invoice(uuid, uuid, uuid, text, numeric, text, date, text) from public, anon;
revoke execute on function public.prj_invoice_status(uuid, text) from public, anon;
grant execute on function public.prj_create(uuid, text, text, text, uuid, date, date) to authenticated;
grant execute on function public.prj_post_update(uuid, text, text, int) to authenticated;
grant execute on function public.prj_save_invoice(uuid, uuid, uuid, text, numeric, text, date, text) to authenticated;
grant execute on function public.prj_invoice_status(uuid, text) to authenticated;
grant select, insert, update, delete on public.projects, public.project_updates, public.project_files, public.invoices, public.project_messages to authenticated;
grant usage on sequence public.invoice_no_seq to authenticated;

-- Names of the people on a project (client, lead, anyone who posted), for anyone who can see it.
create or replace function public.prj_people(p_project uuid)
returns table (id uuid, name text, account_type text, member_id text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.account_type, p.member_id
  from public.profiles p
  where public.prj_can_see(p_project) and p.id in (
    select client_id from public.projects where id = p_project
    union select lead_id from public.projects where id = p_project
    union select sender_id from public.project_messages where project_id = p_project
    union select author_id from public.project_updates where project_id = p_project
    union select added_by from public.project_files where project_id = p_project);
$$;
revoke execute on function public.prj_people(uuid) from public, anon;
grant execute on function public.prj_people(uuid) to authenticated;
