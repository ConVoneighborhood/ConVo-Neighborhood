-- Admin Executive is a role a person holds, not an account. They keep their own portal (Resident, partner or other) before, during and after.
-- The Owner and any Admin Executive can invite someone. The person accepts, and full (master) access turns on. There is no limit on how many.
-- Only the Owner can take it back, which turns that access off.
alter table public.profiles
  add column if not exists chair text check (chair in ('admin_executive')),
  add column if not exists chair_since timestamptz,
  add column if not exists chair_invited_by uuid references public.profiles (id) on delete set null,
  add column if not exists chair_invited_at timestamptz;

-- These fields only change through the functions below (or by the Owner).
create or replace function public.protect_chair() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.chair, new.chair_since, new.chair_invited_by, new.chair_invited_at) is distinct from (old.chair, old.chair_since, old.chair_invited_by, old.chair_invited_at)
    and auth.uid() is not null and coalesce(current_setting('cvn.trusted', true), '') <> 'on' and public.cvn_type() is distinct from 'owner' then
    raise exception 'Use the Admin Executive buttons for this';
  end if;
  return new;
end $$;
drop trigger if exists protect_chair on public.profiles;
create trigger protect_chair before update on public.profiles for each row execute function public.protect_chair();

create or replace function public.cvn_chair_invite(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare p public.profiles; me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid() and status = 'approved';
  if me.id is null or not (me.account_type = 'owner' or me.chair is not null) then raise exception 'Only the Owner or an Admin Executive can invite someone'; end if;
  select * into p from public.profiles where id = p_user and status = 'approved';
  if p.id is null then raise exception 'That account is not approved yet'; end if;
  if p.account_type in ('owner', 'neighbor', 'job_seeker') then raise exception 'Invite a Resident, a partner or a team member'; end if;
  if p.chair is not null then raise exception '% is already an Admin Executive', p.professional_name; end if;
  perform set_config('cvn.trusted', 'on', true);
  update public.profiles set chair_invited_by = me.id, chair_invited_at = now() where id = p_user;
  perform set_config('cvn.trusted', 'off', true);
  insert into public.notifications (user_id, kind, title, body, link) values (p_user, 'account', 'You are invited to be an Admin Executive', coalesce(me.professional_name, 'The Owner') || ' invited you. Open your dashboard to accept or say no. Your own portal stays either way.', '/dashboard');
  if me.account_type <> 'owner' then
    perform public.cvn_notify(array['owner'], 'account', coalesce(me.professional_name, 'An Admin Executive') || ' invited ' || coalesce(p.professional_name, p.email) || ' to be an Admin Executive', 'They get full access when they accept. You can cancel it in Configure.', '/configure#chair');
  end if;
end $$;

create or replace function public.cvn_chair_answer(p_yes boolean) returns void language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid() and status = 'approved' for update;
  if p.id is null or p.chair_invited_at is null then raise exception 'There is no open invitation'; end if;
  perform set_config('cvn.trusted', 'on', true);
  update public.profiles set chair_invited_by = null, chair_invited_at = null,
    chair = case when p_yes then 'admin_executive' end, chair_since = case when p_yes then now() end, is_master = case when p_yes then true else is_master end where id = p.id;
  perform set_config('cvn.trusted', 'off', true);
  perform public.cvn_notify(array['owner'], 'account', coalesce(p.professional_name, p.email) || case when p_yes then ' is now an Admin Executive' else ' said no to Admin Executive' end, null, '/configure#chair');
end $$;

-- The Owner takes the role back, or cancels an invitation that is still open.
create or replace function public.cvn_chair_remove(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if public.cvn_type() is distinct from 'owner' then raise exception 'Only the Owner can take this back'; end if;
  select * into p from public.profiles where id = p_user and (chair is not null or chair_invited_at is not null) for update;
  if p.id is null then raise exception 'That person is not an Admin Executive'; end if;
  update public.profiles set chair = null, chair_since = null, chair_invited_by = null, chair_invited_at = null, is_master = case when p.chair is not null then false else is_master end where id = p_user;
  insert into public.notifications (user_id, kind, title, body, link) values (p_user, 'account',
    case when p.chair is not null then 'You are no longer an Admin Executive' else 'The Admin Executive invitation was cancelled' end, 'Your own portal stays exactly as it is.', '/dashboard');
end $$;
revoke execute on function public.cvn_chair_invite(uuid), public.cvn_chair_answer(boolean), public.cvn_chair_remove(uuid) from public, anon;
grant execute on function public.cvn_chair_invite(uuid), public.cvn_chair_answer(boolean), public.cvn_chair_remove(uuid) to authenticated;
revoke execute on function public.protect_chair() from public, anon, authenticated;

-- Alerts that went to the Admin Executive account now go to everyone who holds the role.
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

-- Everyone on the old Admin Executive account becomes a Resident who is also an Admin Executive.
update public.profiles set account_type = 'resident', chair = 'admin_executive', chair_since = now(), is_master = true
  where account_type = 'admin_assistant' and status = 'approved';

-- The Owner is a Resident too: the account stays the Owner's, and the Resident portal opens beside it.
insert into public.se_roster (user_id, role_track, training_ends) select id, 'Owner', current_date from public.profiles where account_type = 'owner' on conflict do nothing;
