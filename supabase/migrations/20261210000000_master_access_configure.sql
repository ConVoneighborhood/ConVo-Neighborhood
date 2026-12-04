-- Master access: the Owner (Minister Mcneece) and the Admin Assistant (Minister Yeboah) have full, master editing access.
-- Nothing is locked for a master: every table, every rule, every workstation. Plus helpers for the Configure control center.

alter table public.profiles add column if not exists is_master boolean not null default false;

create or replace function public.cvn_is_master(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved' and (account_type = 'owner' or is_master));
$$;

-- Masters count as desk, owner/admin and staff everywhere.
create or replace function public.cvn_is_desk(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved'
                 and (account_type in ('owner', 'admin', 'admin_assistant', 'part_owner') or is_master));
$$;
create or replace function public.is_owner_or_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved' and (account_type in ('owner', 'admin') or is_master));
$$;
create or replace function public.onb_is_staff(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = uid and p.status = 'approved'
                 and (p.account_type in ('owner', 'part_owner', 'admin', 'c_suite', 'board', 'mentor', 'supervisor') or p.is_master));
$$;
create or replace function public.onb_admin_open(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p_user and status = 'approved'
    and (account_type in ('owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite') or is_master));
$$;
create or replace function public.kin_is_firm()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'
    and (account_type in ('owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite', 'board', 'mentor', 'supervisor') or is_master));
$$;
create or replace function public.kin_is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'
    and (account_type in ('kinfolk', 'owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite', 'board', 'mentor', 'supervisor') or is_master));
$$;

-- Profiles: masters can change any account detail. Only the Owner can grant or remove master access or make an Owner.
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or current_setting('cvn.trusted', true) = 'on' then return new; end if;
  if new.id is distinct from old.id or new.member_no is distinct from old.member_no then
    raise exception 'These fields cannot be changed';
  end if;
  if new.is_master is distinct from old.is_master and public.cvn_type() <> 'owner' then
    raise exception 'Only the Owner can grant or remove master access';
  end if;
  if new.account_type = 'owner' and old.account_type <> 'owner' and public.cvn_type() <> 'owner' then
    raise exception 'Only the Owner can make someone an Owner';
  end if;
  if public.cvn_is_master() then return new; end if;
  if new.email is distinct from old.email then raise exception 'These fields cannot be changed'; end if;
  if (new.account_type, new.supervisor_id, new.status, new.approved_by, new.approved_at, new.paying, new.department, new.role_category, new.notes)
     is distinct from (old.account_type, old.supervisor_id, old.status, old.approved_by, old.approved_at, old.paying, old.department, old.role_category, old.notes) then
    if not public.is_owner_or_admin() then
      raise exception 'Only the Owner or an Admin can change account details. Admin Assistants use the approval buttons.';
    end if;
  end if;
  return new;
end $$;

create or replace function public.cvn_set_status(p_user uuid, p_status text, p_note text default null)
returns public.profiles language plpgsql security definer set search_path = public as $$
declare v public.profiles; me text := public.cvn_type(); master boolean := public.cvn_is_master();
begin
  if p_status not in ('approved', 'held', 'rejected', 'suspended') then raise exception 'Unknown status'; end if;
  select * into v from public.profiles where id = p_user;
  if not found then raise exception 'Member not found'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own status'; end if;
  if not public.cvn_is_desk() then raise exception 'Not allowed'; end if;
  if v.account_type = 'owner' then raise exception 'The Owner account cannot be changed here'; end if;
  if not master then
    if public.cvn_is_staff_type(v.account_type) and me <> 'owner' then raise exception 'Only the Owner approves staff and leadership accounts'; end if;
    if p_status = 'suspended' and me not in ('owner', 'part_owner') then raise exception 'Only the Owner can suspend accounts'; end if;
  end if;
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

-- Business Packaging: masters may correct the opt-in too (clean-up).
create or replace function public.bp_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and auth.uid() is not null and auth.uid() <> new.user_id and not public.cvn_is_master() then
    new.opt_in := old.opt_in; new.opted_at := old.opted_at;
  elsif new.opt_in and (tg_op = 'INSERT' or not old.opt_in) then
    new.opted_at := coalesce(new.opted_at, now());
  end if;
  return new;
end $$;

-- Onboarding: masters can open, retake or re-run any test at any time.
create or replace function public.onb_start_attempt(p_test uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_test public.onboarding_tests;
  v_last public.onboarding_attempts;
  v_count int;
  v_id uuid;
  v_master boolean := public.cvn_is_master();
begin
  if v_user is null then raise exception 'Not signed in'; end if;
  select * into v_test from public.onboarding_tests where id = p_test and (is_active or v_master);
  if not found then raise exception 'Test not found'; end if;
  if v_test.kind = 'supervisor_review' then raise exception 'Supervisor reviews are submitted with onb_submit_review'; end if;
  if v_test.stage_id is not null and not public.onb_stage_unlocked(v_user, v_test.stage_id) then
    raise exception 'Finish the earlier onboarding stages first';
  end if;
  select * into v_last from public.onboarding_attempts
   where user_id = v_user and test_id = p_test and status = 'in_progress' order by attempt_no desc limit 1;
  if found then return v_last.id; end if;
  select count(*) into v_count from public.onboarding_attempts where user_id = v_user and test_id = p_test;
  if not v_master then
    if public.onb_test_done(v_user, p_test) then raise exception 'You already passed this test'; end if;
    select * into v_last from public.onboarding_attempts
     where user_id = v_user and test_id = p_test order by attempt_no desc limit 1;
    if found then
      if v_last.status = 'submitted' then raise exception 'Your last attempt is waiting for your mentor to grade it'; end if;
      if v_last.submitted_at > now() - make_interval(hours => v_test.retake_wait_hours) then
        raise exception 'You can retake this test after %', v_last.submitted_at + make_interval(hours => v_test.retake_wait_hours);
      end if;
      if v_count >= v_test.max_attempts_before_mentor and v_last.mentor_note is null then
        raise exception 'Please meet with your mentor before your next attempt';
      end if;
    end if;
  end if;
  insert into public.onboarding_attempts (test_id, user_id, attempt_no) values (p_test, v_user, v_count + 1) returning id into v_id;
  return v_id;
end $$;

-- Every table: masters can read and change everything.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('drop policy if exists master_all on public.%I', t.tablename);
    execute format('create policy master_all on public.%I for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master())', t.tablename);
  end loop;
end $$;

-- Configure helpers (masters only) -----------------------------------------------------
create or replace function public.cfg_tables()
returns table (table_name text, row_count bigint)
language plpgsql stable security definer set search_path = public as $$
declare t record; n bigint;
begin
  if not public.cvn_is_master() then raise exception 'Masters only'; end if;
  for t in select tablename from pg_tables where schemaname = 'public' order by tablename loop
    execute format('select count(*) from public.%I', t.tablename) into n;
    table_name := t.tablename; row_count := n; return next;
  end loop;
end $$;

create or replace function public.cfg_columns(p_table text)
returns table (column_name text, data_type text, is_nullable boolean, has_default boolean, is_pk boolean, col_position int)
language sql stable security definer set search_path = public as $$
  select c.column_name::text, c.data_type::text, c.is_nullable = 'YES', c.column_default is not null or c.is_generated = 'ALWAYS' or c.is_identity = 'YES',
    exists (select 1 from information_schema.table_constraints tc join information_schema.key_column_usage k
              on k.constraint_name = tc.constraint_name and k.table_schema = tc.table_schema and k.table_name = tc.table_name
            where tc.table_schema = 'public' and tc.table_name = p_table and tc.constraint_type = 'PRIMARY KEY' and k.column_name = c.column_name),
    c.ordinal_position::int
  from information_schema.columns c
  where public.cvn_is_master() and c.table_schema = 'public' and c.table_name = p_table
  order by c.ordinal_position;
$$;

create or replace function public.cfg_broadcast(p_roles text[], p_title text, p_body text, p_link text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.cvn_is_master() then raise exception 'Masters only'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Add a title'; end if;
  insert into public.notifications (user_id, kind, title, body, link)
  select id, 'announcement', '📣 ' || trim(p_title), nullif(trim(p_body), ''), nullif(trim(p_link), '')
  from public.profiles where status = 'approved' and (p_roles is null or cardinality(p_roles) = 0 or account_type = any (p_roles));
  get diagnostics n = row_count;
  return n;
end $$;

do $$ declare f text; begin
  foreach f in array array['cvn_is_master(uuid)', 'cfg_tables()', 'cfg_columns(text)', 'cfg_broadcast(text[], text, text, text)', 'onb_admin_open(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- The two masters: Owner (CVN-0001) and Minister Yeboah (CVN-0003) as Admin Assistant.
update public.profiles set is_master = true where account_type = 'owner';
update public.profiles set is_master = true, account_type = 'admin_assistant', status = 'approved',
  professional_name = case when professional_name is null or professional_name = 'bookministeryeboah' then 'Minister Yeboah' else professional_name end,
  approved_at = coalesce(approved_at, now())
where email = 'bookministeryeboah@gmail.com';
