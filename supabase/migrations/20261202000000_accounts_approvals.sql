-- Phase 1 completion (System Setup → Portal Login Map + Member Registry):
-- account approval, Member IDs, paying flag, job seeker → Neighbor move, notifications.

-- 1. Member registry fields ---------------------------------------------------
create sequence if not exists public.member_no_seq;
alter table public.profiles add column if not exists member_no int default nextval('public.member_no_seq');
alter table public.profiles add column if not exists member_id text generated always as ('CVN-' || lpad(member_no::text, 4, '0')) stored;
alter table public.profiles add column if not exists status text not null default 'pending';
alter table public.profiles add column if not exists approved_by uuid references public.profiles (id);
alter table public.profiles add column if not exists approved_at timestamptz;
alter table public.profiles add column if not exists paying boolean not null default false;
alter table public.profiles add column if not exists country text;
alter table public.profiles add column if not exists region text;
alter table public.profiles add column if not exists department text;
alter table public.profiles add column if not exists role_category text;
alter table public.profiles add column if not exists notes text;
do $$ begin
  alter table public.profiles add constraint profiles_status_check check (status in ('pending', 'approved', 'held', 'rejected', 'suspended'));
exception when duplicate_object then null; end $$;

-- Number existing members in the order they joined (the Owner is usually CVN-0001).
update public.profiles p set member_no = r.n from (select id, row_number() over (order by created_at) as n from public.profiles) r where r.id = p.id;
select setval('public.member_no_seq', greatest((select coalesce(max(member_no), 0) from public.profiles), 1));

-- Everyone who joined before approvals existed keeps their access.
update public.profiles set status = 'approved', approved_at = coalesce(approved_at, now()) where status = 'pending';

-- 2. Who can do what ----------------------------------------------------------
create or replace function public.cvn_type(uid uuid default auth.uid())
returns text language sql stable security definer set search_path = public as $$
  select account_type from public.profiles where id = uid;
$$;

-- Owner, Admin and Admin Assistant run the approvals queue and member registry.
create or replace function public.cvn_is_desk(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved'
                 and account_type in ('owner', 'admin', 'admin_assistant', 'part_owner'));
$$;

-- Staff/leadership accounts: only the Owner may approve them (Portal Login Map).
create or replace function public.cvn_is_staff_type(t text)
returns boolean language sql immutable as $$
  select t in ('owner', 'part_owner', 'admin', 'admin_assistant', 'c_suite', 'board', 'mentor', 'supervisor');
$$;

-- 3. Sign-up: who may self-register and who starts approved ---------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_type text := coalesce(m ->> 'account_type', 'neighbor');
  v_status text;
begin
  -- Owner is set up at launch only; anything unknown becomes a Neighbor.
  if v_type not in ('neighbor', 'job_seeker', 'resident', 'kinfolk', 'admin_assistant', 'c_suite', 'board', 'part_owner') then
    v_type := 'neighbor';
  end if;
  -- Neighbors (prospects) and Job Seekers are approved automatically; everyone else waits.
  v_status := case when v_type in ('neighbor', 'job_seeker') then 'approved' else 'pending' end;
  insert into public.profiles (id, email, professional_name, account_type, status, country, region)
  values (new.id, new.email, coalesce(nullif(m ->> 'professional_name', ''), split_part(new.email, '@', 1)), v_type, v_status,
          nullif(m ->> 'country', ''), nullif(m ->> 'region', ''))
  on conflict (id) do nothing;
  return new;
end $$;

-- 4. Field protection (members can edit their own name/location only) ----------
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or current_setting('cvn.trusted', true) = 'on' then return new; end if;
  if new.id is distinct from old.id or new.email is distinct from old.email
     or new.member_no is distinct from old.member_no then
    raise exception 'These fields cannot be changed';
  end if;
  if (new.account_type, new.supervisor_id, new.status, new.approved_by, new.approved_at, new.paying, new.department, new.role_category, new.notes)
     is distinct from (old.account_type, old.supervisor_id, old.status, old.approved_by, old.approved_at, old.paying, old.department, old.role_category, old.notes) then
    if not public.is_owner_or_admin() then
      raise exception 'Only the Owner or an Admin can change account details. Admin Assistants use the approval buttons.';
    end if;
    if new.account_type = 'owner' and old.account_type <> 'owner' and public.cvn_type() <> 'owner' then
      raise exception 'Only the Owner can make someone an Owner';
    end if;
  end if;
  return new;
end $$;

-- 5. Notifications -------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_mark_read on public.notifications;
create policy notifications_mark_read on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.cvn_notify(p_roles text[], p_kind text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, link)
  select id, p_kind, p_title, p_body, p_link from public.profiles
  where account_type = any (p_roles) and status = 'approved';
$$;
revoke execute on function public.cvn_notify(text[], text, text, text, text) from public, anon, authenticated;

-- Every new registration notifies the Owner (and Admin Assistants for the groups they approve).
create or replace function public.notify_new_member()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.cvn_notify(
    case when public.cvn_is_staff_type(new.account_type) then array['owner'] else array['owner', 'admin', 'admin_assistant'] end,
    'registration',
    'New ' || replace(new.account_type, '_', ' ') || ': ' || coalesce(new.professional_name, new.email),
    case when new.status = 'pending' then 'Waiting for approval.' else 'Approved automatically.' end,
    '/admin');
  return new;
end $$;
drop trigger if exists notify_new_member on public.profiles;
create trigger notify_new_member after insert on public.profiles for each row execute function public.notify_new_member();

-- 6. Approval actions ------------------------------------------------------------
create or replace function public.cvn_set_status(p_user uuid, p_status text, p_note text default null)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare v public.profiles; me text := public.cvn_type();
begin
  if p_status not in ('approved', 'held', 'rejected', 'suspended') then raise exception 'Unknown status'; end if;
  select * into v from public.profiles where id = p_user;
  if not found then raise exception 'Member not found'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own status'; end if;
  if not public.cvn_is_desk() then raise exception 'Not allowed'; end if;
  if v.account_type = 'owner' then raise exception 'The Owner account cannot be changed here'; end if;
  if public.cvn_is_staff_type(v.account_type) and me <> 'owner' then raise exception 'Only the Owner approves staff and leadership accounts'; end if;
  if p_status = 'suspended' and me not in ('owner', 'part_owner') then raise exception 'Only the Owner can suspend accounts'; end if;
  perform set_config('cvn.trusted', 'on', true);
  update public.profiles set status = p_status,
    approved_by = case when p_status = 'approved' then auth.uid() else approved_by end,
    approved_at = case when p_status = 'approved' then now() else approved_at end,
    notes = coalesce(nullif(p_note, ''), notes)
  where id = p_user returning * into v;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, 'account', case p_status when 'approved' then 'Your account is approved. Welcome to the Neighborhood!'
                                           when 'held' then 'Your account is on hold'
                                           when 'rejected' then 'Your registration was not approved'
                                           else 'Your account is suspended' end, p_note, '/dashboard');
  return v;
end $$;

-- Mark a member as paying. A paying Job Seeker moves to a Neighbor account and the Owner and Admins are told.
create or replace function public.cvn_set_paying(p_user uuid, p_paying boolean)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare v public.profiles;
begin
  if not public.cvn_is_desk() then raise exception 'Not allowed'; end if;
  perform set_config('cvn.trusted', 'on', true);
  update public.profiles set paying = p_paying where id = p_user returning * into v;
  if not found then raise exception 'Member not found'; end if;
  if p_paying and v.account_type = 'job_seeker' then
    update public.profiles set account_type = 'neighbor', role_category = coalesce(role_category, 'Job seeker client'),
      department = coalesce(department, 'Job Consulting') where id = p_user returning * into v;
    perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'paying_job_seeker',
      coalesce(v.professional_name, v.email) || ' is now paying', 'Moved from Job Seeker to a Neighbor account.', '/admin');
    insert into public.notifications (user_id, kind, title, link) values (p_user, 'account', 'Your Neighbor account is ready', '/dashboard');
  end if;
  return v;
end $$;

-- Registry details an Admin Assistant may fill in (not the account type).
create or replace function public.cvn_update_member(p_user uuid, p_department text, p_role_category text, p_notes text)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare v public.profiles;
begin
  if not public.cvn_is_desk() then raise exception 'Not allowed'; end if;
  perform set_config('cvn.trusted', 'on', true);
  update public.profiles set department = nullif(p_department, ''), role_category = nullif(p_role_category, ''), notes = nullif(p_notes, '')
  where id = p_user returning * into v;
  return v;
end $$;

grant execute on function public.cvn_set_status(uuid, text, text), public.cvn_set_paying(uuid, boolean), public.cvn_update_member(uuid, text, text, text) to authenticated;

-- 7. Who can read the registry -----------------------------------------------------
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_owner_or_admin() or public.cvn_is_desk());

-- 8. Only approved Residents get past onboarding Stage 1 ---------------------------
create or replace function public.onb_stage_unlocked(p_user uuid, p_stage uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (
      (select position from public.onboarding_stages where id = p_stage) <= 1
      or exists (select 1 from public.profiles where id = p_user and status = 'approved')
    )
    and not exists (
      select 1 from public.onboarding_stages prev
      where prev.position < (select position from public.onboarding_stages where id = p_stage)
        and not public.onb_stage_complete(p_user, prev.id));
$$;

-- Staff checks only count approved staff.
create or replace function public.onb_is_staff(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = uid and p.status = 'approved'
                 and p.account_type in ('owner', 'part_owner', 'admin', 'c_suite', 'board', 'mentor', 'supervisor'));
$$;

create or replace function public.is_owner_or_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved' and account_type in ('owner', 'admin'));
$$;
