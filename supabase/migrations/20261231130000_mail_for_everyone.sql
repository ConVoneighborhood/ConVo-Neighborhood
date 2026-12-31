-- CVN Mail for every member: each approved person has an address made from their professional or influencer name.
-- It is opened for them automatically; at first sign-in they sign up for it by keeping it or choosing another. After that the office changes it.
-- Everyone in the portal can find and write to everyone else by name. Only the team can write to addresses outside the portal.

alter table public.mail_accounts
  add column if not exists confirmed_at timestamptz,
  add column if not exists aliases text[] not null default '{}';   -- earlier addresses still arrive

create or replace function public.mail_reserved(v text) returns boolean language sql immutable set search_path = public as $$
  select v in ('admin', 'administrator', 'postmaster', 'abuse', 'hostmaster', 'webmaster', 'noreply', 'no-reply', 'security', 'billing', 'support', 'info', 'conversation', 'neighbors',
    'owner', 'ceo', 'cfo', 'coo', 'president', 'hr', 'payroll', 'legal', 'contact', 'hello', 'help', 'sales', 'team', 'office', 'staff', 'mail', 'email', 'news', 'marketing',
    'accounts', 'accounting', 'invoices', 'payments', 'refunds', 'jobs', 'careers', 'cvn', 'convo', 'convoneighborhood', 'convo.neighborhood') $$;

create or replace function public.mail_is_free(v text, uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select not public.mail_reserved(v) and not exists (select 1 from public.mail_accounts a where (a.user_id is distinct from uid)
    and (a.address = v || '@convoneighborhood.com' or (v || '@convoneighborhood.com') = any (a.aliases))) $$;

create or replace function public.mail_open_address(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare p public.profiles; base text; v text; n int := 1; nm text;
begin
  select * into p from public.profiles where id = p_user and status = 'approved';
  if p.id is null then return; end if;
  nm := left(trim(regexp_replace(coalesce(nullif(trim(p.professional_name), ''), 'Member'), '[<>"\r\n]', '', 'g')), 80);
  if nm = '' then nm := 'Member'; end if;
  if exists (select 1 from public.mail_accounts where user_id = p_user) then
    update public.mail_accounts set display_name = nm where user_id = p_user and display_name is distinct from nm;
    return;
  end if;
  base := left(trim(both '.' from regexp_replace(regexp_replace(normalize(lower(nm), NFKD), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '.', 'g')), 32);
  base := trim(both '.' from base);
  if length(base) < 2 then base := 'member'; end if;
  v := base;
  while not public.mail_is_free(v, p_user) loop n := n + 1; v := base || n; end loop;
  insert into public.mail_accounts (address, display_name, kind, user_id) values (v || '@convoneighborhood.com', nm, 'staff', p_user);
end $$;

-- A problem with an address must never stop someone from signing up.
create or replace function public.mail_open_on_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.mail_open_address(new.id);
  return null;
exception when others then return null;
end $$;
drop trigger if exists mail_open_on_profile on public.profiles;
create trigger mail_open_on_profile after insert or update of status, professional_name on public.profiles for each row when (new.status = 'approved') execute function public.mail_open_on_profile();

-- What to say about an address while someone types it.
create or replace function public.mail_check_address(p_local text) returns text language plpgsql stable security definer set search_path = public as $$
declare v text := lower(trim(p_local));
begin
  if auth.uid() is null then return 'Sign in first.'; end if;
  if v !~ '^[a-z0-9][a-z0-9._-]{0,38}[a-z0-9]$' or v ~ '[._-]{2}' then return 'Use 2 to 40 letters or numbers. Dots and dashes can go in the middle.'; end if;
  if public.mail_reserved(v) then return 'That name is kept for the firm.'; end if;
  if not public.mail_is_free(v, auth.uid()) then return 'Someone already has that one.'; end if;
  return 'ok';
end $$;

create or replace function public.mail_choose_address(p_local text) returns text language plpgsql security definer set search_path = public as $$
declare v text := lower(trim(p_local)); a public.mail_accounts; s text; adr text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and status = 'approved') then raise exception 'Your account must be approved first.'; end if;
  perform public.mail_open_address(auth.uid());
  select * into a from public.mail_accounts where user_id = auth.uid() for update;
  if a.confirmed_at is not null then raise exception 'You already chose your address. The master office can change it for you.'; end if;
  s := public.mail_check_address(v);
  if s <> 'ok' then raise exception '%', s; end if;
  adr := v || '@convoneighborhood.com';
  update public.mail_accounts set address = adr, confirmed_at = now(),
    aliases = case when a.address = adr then aliases else array_append(array_remove(aliases, adr), a.address) end where id = a.id;
  return adr;
exception when unique_violation then raise exception 'Someone already has that one.';
end $$;

-- The Owner and Admin Executive can set or change anyone's address.
create or replace function public.mail_give_address(p_user uuid, p_local text, p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare v text := lower(trim(p_local)); a public.mail_accounts; adr text := lower(trim(p_local)) || '@convoneighborhood.com';
begin
  if not public.cvn_is_master() then raise exception 'Only the Owner and Admin Executive can give out addresses.'; end if;
  if not exists (select 1 from public.profiles where id = p_user and status = 'approved') then raise exception 'That account is not approved yet.'; end if;
  if v !~ '^[a-z0-9][a-z0-9._-]{0,38}[a-z0-9]$' then raise exception 'Use letters, numbers, dots or dashes only.'; end if;
  if public.mail_reserved(v) then raise exception 'That name is reserved for the firm.'; end if;
  if not public.mail_is_free(v, p_user) then raise exception 'That address is taken.'; end if;
  perform public.mail_open_address(p_user);
  select * into a from public.mail_accounts where user_id = p_user for update;
  update public.mail_accounts set address = adr, confirmed_at = now(), display_name = coalesce(nullif(trim(p_name), ''), display_name),
    aliases = case when a.address = adr then aliases else array_append(array_remove(aliases, adr), a.address) end where id = a.id;
  insert into public.notifications (user_id, kind, title, body, link) values (p_user, 'mail', '✉️ Your CVN email address', adr, '/mail');
  return adr;
exception when unique_violation then raise exception 'That address is taken.';
end $$;

create or replace function public.mail_can_use(acc uuid, uid uuid default auth.uid()) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mail_accounts a where a.id = acc and
    ((a.kind = 'office' and public.cvn_is_master(uid)) or (a.kind = 'staff' and a.active and a.user_id = uid
      and exists (select 1 from public.profiles p where p.id = uid and p.status = 'approved')))) $$;
drop policy if exists mail_accounts_own on public.mail_accounts;
create policy mail_accounts_own on public.mail_accounts for select to authenticated using (user_id = auth.uid());

-- Names to pick from when writing. Never shows anyone's private email.
create or replace function public.mail_directory() returns table (name text, address text, account_type text, position_title text)
language sql stable security definer set search_path = public as $$
  select x.name, x.address, x.account_type, x.position_title from (
    select 'Master office'::text as name, a.address, 'office'::text as account_type, null::text as position_title, 0 as o from public.mail_accounts a where a.kind = 'office' and a.active
    union all
    select a.display_name, a.address, p.account_type, p.primary_position, 1 from public.mail_accounts a join public.profiles p on p.id = a.user_id
      where a.kind = 'staff' and a.active and p.status = 'approved' and p.id <> auth.uid()
  ) x where exists (select 1 from public.profiles me where me.id = auth.uid() and me.status = 'approved') order by x.o, lower(x.name);
$$;

create or replace function public.mail_send(p_account uuid, p_to text, p_subject text, p_body text) returns text
language plpgsql security definer set search_path = public as $$
declare a public.mail_accounts; b public.mail_accounts; t text := lower(trim(p_to)); m public.profiles; st text; team boolean := public.cvn_is_team(); lim int;
begin
  if not public.mail_can_use(p_account) then raise exception 'You cannot send from that address.'; end if;
  if t !~ '^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$' or length(t) > 254 then raise exception 'That email address does not look right.'; end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Write a message first.'; end if;
  lim := case when team then 60 else 20 end;
  if (select count(*) from public.mail_messages where created_by = auth.uid() and direction = 'out' and kind = 'direct' and created_at > now() - interval '1 hour') >= lim then
    raise exception 'That is % emails in an hour. Take a short break.', lim; end if;
  select * into a from public.mail_accounts where id = p_account;
  select * into b from public.mail_accounts where address = t and active;
  if b.id is null then select * into b from public.mail_accounts where t = any (aliases) and active limit 1; if b.id is not null then t := b.address; end if; end if;
  if b.kind = 'marketing' then select * into b from public.mail_accounts where kind = 'office' limit 1; end if;
  if b.id = a.id then raise exception 'That is the address you are sending from.'; end if;
  if b.id is not null then
    st := 'internal';
    insert into public.mail_messages (account_id, direction, status, counterpart, counterpart_name, subject, body, created_by)
    values (b.id, 'in', 'internal', a.address, a.display_name, trim(coalesce(p_subject, '')), p_body, auth.uid());
  else
    if not team then raise exception 'Your CVN address reaches everyone in the portal. Pick a name from the list.'; end if;
    if t like '%@convoneighborhood.com' then raise exception 'Nobody has that CVN address. Pick a name from the list.'; end if;
    if a.kind = 'office' then select * into m from public.profiles where lower(email) = t and status = 'approved' limit 1; end if;
    if coalesce((public.mail_setting('connected'))::boolean, false) then
      if exists (select 1 from public.mail_suppressions where email = t) then raise exception 'We cannot email this person: an earlier email bounced or they marked us as spam.'; end if;
      st := 'queued';
    elsif m.id is not null then st := 'internal';
    else raise exception 'Outside email is not switched on yet. You can write to anyone in the portal today.'; end if;
    if m.id is not null then
      insert into public.notifications (user_id, kind, title, body, link) values (m.id, 'mail', '✉️ The master office wrote to you', left(trim(coalesce(p_subject, '')), 300), '/mail');
    end if;
  end if;
  insert into public.mail_messages (account_id, direction, status, counterpart, counterpart_name, member_user_id, subject, body, created_by)
  values (a.id, 'out', st, t, coalesce(b.display_name, m.professional_name, ''), m.id, trim(coalesce(p_subject, '')), p_body, auth.uid());
  return st;
end $$;

do $$ declare f text; begin
  foreach f in array array['mail_check_address(text)', 'mail_choose_address(text)', 'mail_directory()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function public.mail_reserved(text), public.mail_is_free(text, uuid), public.mail_open_address(uuid), public.mail_open_on_profile() from public, anon, authenticated;

-- Everyone who is already here.
select public.mail_open_address(id) from public.profiles where status = 'approved' order by created_at;
