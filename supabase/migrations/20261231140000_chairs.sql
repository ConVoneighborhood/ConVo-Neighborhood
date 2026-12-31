-- The Admin Executive is a chair, not an account. A Resident holds it while the Owner says so, and keeps their Resident portal before, during and after.
-- Holding the chair turns on full (master) access; giving it up turns that access off. One person holds it at a time.

alter table public.profiles
  add column if not exists chair text check (chair in ('admin_executive')),
  add column if not exists chair_since timestamptz;
create unique index if not exists profiles_one_per_chair on public.profiles (chair) where chair is not null;

-- Only the Owner can hand out or take back a chair, however the change is made.
create or replace function public.protect_chair() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.chair is distinct from old.chair and auth.uid() is not null and public.cvn_type() <> 'owner' then
    raise exception 'Only the Owner can give or take back a chair';
  end if;
  return new;
end $$;
drop trigger if exists protect_chair on public.profiles;
create trigger protect_chair before update on public.profiles for each row execute function public.protect_chair();

create or replace function public.cvn_set_chair(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if public.cvn_type() is distinct from 'owner' then raise exception 'Only the Owner can give or take back a chair'; end if;
  select * into p from public.profiles where id = p_user and status = 'approved';
  if p.id is null then raise exception 'That account is not approved'; end if;
  if not p_on then
    update public.profiles set chair = null, chair_since = null, is_master = false where id = p_user and chair = 'admin_executive';
    if not found then raise exception 'That person does not hold the chair'; end if;
    insert into public.notifications (user_id, kind, title, body, link) values (p_user, 'account', 'You no longer hold the Admin Executive chair', 'Your Resident portal stays exactly as it is.', '/dashboard');
    return;
  end if;
  if p.account_type <> 'resident' then raise exception 'The chair is for Residents. Make this person a Resident first'; end if;
  update public.profiles set chair = null, chair_since = null, is_master = false where chair = 'admin_executive' and id <> p_user;
  update public.profiles set chair = 'admin_executive', chair_since = now(), is_master = true where id = p_user;
  insert into public.notifications (user_id, kind, title, body, link) values (p_user, 'account', 'You hold the Admin Executive chair', 'You keep your Resident portal and also see everything the Owner sees.', '/dashboard');
end $$;
revoke execute on function public.cvn_set_chair(uuid, boolean) from public, anon;
grant execute on function public.cvn_set_chair(uuid, boolean) to authenticated;
revoke execute on function public.protect_chair() from public, anon, authenticated;

-- Alerts that went to the Admin Executive account now go to whoever holds the chair.
create or replace function public.cvn_notify(p_roles text[], p_kind text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, link)
  select id, p_kind, p_title, p_body, p_link from public.profiles
  where status = 'approved' and (account_type = any (p_roles) or (chair = 'admin_executive' and 'admin_assistant' = any (p_roles)));
$$;

create or replace function public.notify_bp_member() returns trigger language plpgsql security definer set search_path = public as $$
declare who text; typ text; helper uuid;
begin
  if new.opt_in and (tg_op = 'INSERT' or not old.opt_in) then
    select coalesce(professional_name, email), account_type into who, typ from public.profiles where id = new.user_id;
    select coalesce((select consultant_id from public.career_profiles where user_id = new.user_id),
                    (select supervisor_id from public.profiles where id = new.user_id and account_type = 'resident'),
                    (select relationship_owner_id from public.kinfolk_profiles where user_id = new.user_id)) into helper;
    if helper is not null then
      insert into public.notifications (user_id, kind, title, body, link)
      values (helper, 'business', who || ' started Business Packaging', coalesce(new.business_name, new.idea), '/business/' || new.user_id);
    end if;
    insert into public.notifications (user_id, kind, title, body, link)
    select id, 'business', who || ' (' || replace(typ, '_', ' ') || ') started Business Packaging', coalesce(new.business_name, new.idea), '/business/' || new.user_id
    from public.profiles where (account_type in ('owner', 'admin', 'admin_assistant') or chair = 'admin_executive') and status = 'approved'
      and id is distinct from helper and id <> new.user_id;
  end if;
  return new;
end $$;

create or replace function public.notify_project_message() returns trigger language plpgsql security definer set search_path = public as $$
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
    union select id from public.profiles where (account_type in ('owner', 'admin', 'admin_assistant') or chair = 'admin_executive') and status = 'approved' and new.sender_id = pr.client_id
  ) x where u is not null and u <> new.sender_id;
  return new;
end $$;

-- Nobody can sign up as Admin Executive any more; it is only given.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_type text := coalesce(m ->> 'account_type', 'neighbor');
  v_status text;
begin
  if v_type not in ('neighbor', 'job_seeker', 'resident', 'kinfolk', 'c_suite', 'board', 'part_owner') then v_type := 'neighbor'; end if;
  v_status := case when v_type in ('neighbor', 'job_seeker') then 'approved' else 'pending' end;
  insert into public.profiles (id, email, professional_name, account_type, status, country, region)
  values (new.id, new.email, coalesce(nullif(m ->> 'professional_name', ''), split_part(new.email, '@', 1)), v_type, v_status,
          nullif(m ->> 'country', ''), nullif(m ->> 'region', ''))
  on conflict (id) do nothing;
  return new;
end $$;

-- Anyone who held the old Admin Executive account becomes a Resident who holds the chair.
update public.profiles set account_type = 'resident', chair = 'admin_executive', chair_since = now(), is_master = true
  where id = (select id from public.profiles where account_type = 'admin_assistant' and status = 'approved' order by created_at limit 1);

-- The Owner is a Resident too: the account stays the Owner's, and the Resident portal opens beside it.
insert into public.se_roster (user_id, role_track, training_ends) select id, 'Owner', current_date from public.profiles where account_type = 'owner' on conflict do nothing;
