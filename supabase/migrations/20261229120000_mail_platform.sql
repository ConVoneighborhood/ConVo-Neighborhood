-- CVN Mail: the firm's own email platform.
-- Rules: conversation@ is read and answered by the Owner and Admin Executive only. A contractor's or staff member's
-- inbox is private to that person. Marketing is separate, goes only to people who agreed, and stops itself at a 0.3% spam rate.
create table public.mail_accounts (
  id uuid primary key default gen_random_uuid(),
  address text not null unique check (address = lower(address) and address ~ '^[a-z0-9][a-z0-9._-]{0,62}@([a-z0-9-]+\.)*convoneighborhood\.com$'),
  display_name text not null check (length(display_name) between 1 and 80 and display_name !~ '[<>"\r\n]'),
  kind text not null check (kind in ('office', 'staff', 'marketing')),
  user_id uuid unique references public.profiles(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.mail_contacts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and email ~ '^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$'),
  name text not null default '' check (length(name) <= 120),
  source text not null check (length(trim(source)) between 3 and 200),
  token uuid not null unique default gen_random_uuid(),
  unsubscribed_at timestamptz,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.mail_campaigns (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (length(trim(subject)) between 3 and 200 and subject !~ '[\r\n]'),
  body text not null check (length(trim(body)) between 10 and 20000),
  status text not null default 'draft' check (status in ('draft', 'ready', 'sending', 'cancelled')),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  sent_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create table public.mail_messages (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.mail_accounts(id) on delete cascade,
  campaign_id uuid references public.mail_campaigns(id) on delete set null,
  contact_id uuid references public.mail_contacts(id) on delete set null,
  member_user_id uuid references public.profiles(id) on delete set null,
  direction text not null check (direction in ('in', 'out')),
  kind text not null default 'direct' check (kind in ('direct', 'marketing')),
  -- internal: delivered inside the portal. queued/sending/sent/failed: on its way through the delivery service. received: came from outside.
  status text not null check (status in ('internal', 'queued', 'sending', 'sent', 'failed', 'received', 'cancelled')),
  counterpart text not null,
  counterpart_name text not null default '',
  subject text not null default '' check (length(subject) <= 300),
  body text not null default '' check (length(body) <= 100000),
  provider_id text,
  rfc_message_id text,
  has_attachments boolean not null default false,
  read_at timestamptz,
  attempts int not null default 0,
  error text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz, sent_at timestamptz, delivered_at timestamptz, bounced_at timestamptz, complained_at timestamptz
);
create index mail_messages_account_idx on public.mail_messages (account_id, created_at desc);
create index mail_messages_member_idx on public.mail_messages (member_user_id, created_at desc) where member_user_id is not null;
create index mail_messages_queue_idx on public.mail_messages (kind, created_at) where status in ('queued', 'sending');
create index mail_messages_sent_idx on public.mail_messages (sent_at) where sent_at is not null;
create unique index mail_messages_provider_idx on public.mail_messages (provider_id, account_id) where provider_id is not null;
create table public.mail_suppressions (
  email text primary key, reason text not null check (reason in ('bounce', 'complaint')), created_at timestamptz not null default now()
);
create table public.mail_checks (
  day date not null, user_id uuid not null references public.profiles(id) on delete cascade,
  items text[] not null default '{}', gmail_rate numeric check (gmail_rate between 0 and 100), note text check (length(note) <= 1000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (day, user_id)
);

insert into public.mail_accounts (address, display_name, kind) values
  ('conversation@convoneighborhood.com', 'ConVo Neighborhood', 'office'),
  ('neighbors@news.convoneighborhood.com', 'ConVo Neighborhood', 'marketing');
insert into public.cvn_settings (key, value) values ('mail', '{"connected": false, "daily_limit": 100, "marketing_paused": false, "marketers": [], "postal_address": ""}'::jsonb)
  on conflict (key) do nothing;

-- Who is who --------------------------------------------------------------------------------------------------------
create function public.mail_today() returns date language sql stable set search_path = public as $$ select (now() at time zone 'America/Chicago')::date $$;
create function public.mail_setting(k text) returns jsonb language sql stable security definer set search_path = public as $$ select value -> k from public.cvn_settings where key = 'mail' $$;
create function public.cvn_is_team(uid uuid default auth.uid()) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved' and (account_type = 'resident' or public.cvn_is_staff_type(account_type) or is_master)) $$;
create function public.mail_can_use(acc uuid, uid uuid default auth.uid()) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mail_accounts a where a.id = acc and
    ((a.kind = 'office' and public.cvn_is_master(uid)) or (a.kind = 'staff' and a.active and a.user_id = uid and public.cvn_is_team(uid)))) $$;
create function public.mail_can_market(uid uuid default auth.uid()) returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_master(uid) or (public.cvn_is_team(uid) and coalesce(public.mail_setting('marketers') ? uid::text, false)) $$;

alter table public.mail_accounts enable row level security;
alter table public.mail_messages enable row level security;
alter table public.mail_contacts enable row level security;
alter table public.mail_campaigns enable row level security;
alter table public.mail_suppressions enable row level security;
alter table public.mail_checks enable row level security;
create policy mail_accounts_read on public.mail_accounts for select to authenticated using (public.cvn_is_team());
create policy mail_messages_read on public.mail_messages for select to authenticated using (
  (kind = 'direct' and public.mail_can_use(account_id)) or (kind = 'direct' and member_user_id = auth.uid()) or (kind = 'marketing' and public.mail_can_market()));
create policy mail_contacts_read on public.mail_contacts for select to authenticated using (public.mail_can_market());
create policy mail_campaigns_read on public.mail_campaigns for select to authenticated using (public.mail_can_market());
create policy mail_campaigns_add on public.mail_campaigns for insert to authenticated with check (public.mail_can_market() and created_by = auth.uid() and status in ('draft', 'ready') and sent_by is null and sent_at is null);
create policy mail_campaigns_edit on public.mail_campaigns for update to authenticated using (public.mail_can_market() and status in ('draft', 'ready'))
  with check (public.mail_can_market() and status in ('draft', 'ready', 'cancelled') and sent_by is null and sent_at is null);
create policy mail_suppressions_read on public.mail_suppressions for select to authenticated using (public.mail_can_market());
create policy mail_checks_read on public.mail_checks for select to authenticated using (user_id = auth.uid() or public.cvn_is_desk());
-- Messages, contacts, addresses and checks are only written by the functions below.
revoke insert, update, delete on public.mail_accounts, public.mail_messages, public.mail_contacts, public.mail_suppressions, public.mail_checks from anon, authenticated;
revoke all on public.mail_accounts, public.mail_messages, public.mail_contacts, public.mail_campaigns, public.mail_suppressions, public.mail_checks from anon;
revoke delete on public.mail_campaigns from authenticated;
create trigger zz_audit after insert or update on public.mail_accounts for each row execute function public.cvn_audit_row();
create trigger zz_audit after insert or update on public.mail_campaigns for each row execute function public.cvn_audit_row();

-- Tells the right people that something arrived.
create function public.mail_notify_in() returns trigger language plpgsql security definer set search_path = public as $$
declare a public.mail_accounts;
begin
  select * into a from public.mail_accounts where id = new.account_id;
  if a.kind = 'office' then
    perform public.cvn_notify(array['owner', 'admin_assistant'], 'mail', '✉️ New message to the master office', left(coalesce(nullif(new.counterpart_name, ''), new.counterpart) || ' · ' || new.subject, 300), '/mail');
  elsif a.user_id is not null then
    insert into public.notifications (user_id, kind, title, body, link) values (a.user_id, 'mail', '✉️ New email', left(coalesce(nullif(new.counterpart_name, ''), new.counterpart) || ' · ' || new.subject, 300), '/mail');
  end if;
  return null;
exception when others then return null;
end $$;
create trigger mail_notify_in after insert on public.mail_messages for each row when (new.direction = 'in') execute function public.mail_notify_in();

-- Writing -----------------------------------------------------------------------------------------------------------
create function public.mail_send(p_account uuid, p_to text, p_subject text, p_body text) returns text
language plpgsql security definer set search_path = public as $$
declare a public.mail_accounts; b public.mail_accounts; t text := lower(trim(p_to)); m public.profiles; st text; me public.profiles;
begin
  if not public.mail_can_use(p_account) then raise exception 'You cannot send from that address.'; end if;
  if t !~ '^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$' or length(t) > 254 then raise exception 'That email address does not look right.'; end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Write a message first.'; end if;
  if (select count(*) from public.mail_messages where created_by = auth.uid() and direction = 'out' and kind = 'direct' and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'That is 60 emails in an hour. Take a short break so we stay out of spam.'; end if;
  select * into a from public.mail_accounts where id = p_account;
  select * into me from public.profiles where id = auth.uid();
  if t = a.address then raise exception 'That is the address you are sending from.'; end if;
  select * into b from public.mail_accounts where address = t and active;
  if b.kind = 'marketing' then select * into b from public.mail_accounts where kind = 'office' limit 1; end if;
  if b.id is not null then
    st := 'internal';
    insert into public.mail_messages (account_id, direction, status, counterpart, counterpart_name, subject, body, created_by)
    values (b.id, 'in', 'internal', a.address, a.display_name, trim(coalesce(p_subject, '')), p_body, auth.uid());
  else
    if a.kind = 'office' then select * into m from public.profiles where lower(email) = t and status = 'approved' limit 1; end if;
    if coalesce((public.mail_setting('connected'))::boolean, false) then
      if exists (select 1 from public.mail_suppressions where email = t) then raise exception 'We cannot email this person: an earlier email bounced or they marked us as spam.'; end if;
      st := 'queued';
    elsif m.id is not null then st := 'internal';
    else raise exception 'Outside email is not switched on yet. You can write to CVN addresses and portal members today.'; end if;
    if m.id is not null then
      insert into public.notifications (user_id, kind, title, body, link) values (m.id, 'mail', '✉️ The master office wrote to you', left(trim(coalesce(p_subject, '')), 300), '/mail');
    end if;
  end if;
  insert into public.mail_messages (account_id, direction, status, counterpart, counterpart_name, member_user_id, subject, body, created_by)
  values (a.id, 'out', st, t, coalesce(b.display_name, m.professional_name, ''), m.id, trim(coalesce(p_subject, '')), p_body, auth.uid());
  return st;
end $$;

-- Anyone with an approved portal account can write to the master office.
create function public.mail_to_office(p_subject text, p_body text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me public.profiles; o uuid;
begin
  select * into me from public.profiles where id = auth.uid() and status = 'approved';
  if me.id is null then raise exception 'Your account must be approved first.'; end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Write a message first.'; end if;
  if (select count(*) from public.mail_messages where created_by = me.id and created_at > now() - interval '1 hour') >= 20 then raise exception 'Please wait a little before sending more.'; end if;
  select id into o from public.mail_accounts where kind = 'office' limit 1;
  insert into public.mail_messages (account_id, direction, status, counterpart, counterpart_name, member_user_id, subject, body, created_by)
  values (o, 'in', 'internal', lower(me.email), coalesce(me.professional_name, ''), me.id, trim(coalesce(p_subject, '')), p_body, me.id);
  return true;
end $$;
create function public.mail_mark_read(p_account uuid, p_counterpart text) returns void language sql security definer set search_path = public as $$
  update public.mail_messages set read_at = now() where account_id = p_account and counterpart = p_counterpart and direction = 'in' and read_at is null and public.mail_can_use(p_account) $$;
create function public.mail_unread() returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.mail_messages m where m.direction = 'in' and m.kind = 'direct' and m.read_at is null and public.mail_can_use(m.account_id) $$;

-- Addresses and settings (Owner and Admin Executive) --------------------------------------------------------------------
create function public.mail_give_address(p_user uuid, p_local text, p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare v text := lower(trim(p_local));
begin
  if not public.cvn_is_master() then raise exception 'Only the Owner and Admin Executive can give out addresses.'; end if;
  if not public.cvn_is_team(p_user) then raise exception 'Addresses are for approved team members and contractors.'; end if;
  if v !~ '^[a-z0-9][a-z0-9._-]{1,40}$' then raise exception 'Use letters, numbers, dots or dashes only.'; end if;
  if v in ('admin', 'administrator', 'postmaster', 'abuse', 'hostmaster', 'webmaster', 'noreply', 'no-reply', 'security', 'billing', 'support', 'info', 'conversation', 'neighbors') then raise exception 'That name is reserved for the firm.'; end if;
  insert into public.mail_accounts (address, display_name, kind, user_id) values (v || '@convoneighborhood.com', trim(p_name), 'staff', p_user);
  insert into public.notifications (user_id, kind, title, body, link) values (p_user, 'mail', '✉️ You have a CVN email address', v || '@convoneighborhood.com', '/mail');
  return v || '@convoneighborhood.com';
exception when unique_violation then raise exception 'That address is taken, or this person already has one.';
end $$;
create function public.mail_set_active(p_account uuid, p_active boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.cvn_is_master() then raise exception 'Not allowed'; end if;
  update public.mail_accounts set active = p_active where id = p_account and kind = 'staff';
end $$;
create function public.mail_save_settings(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare v jsonb := '{}'::jsonb;
begin
  if not public.cvn_is_master() then raise exception 'Not allowed'; end if;
  if p ? 'daily_limit' then v := v || jsonb_build_object('daily_limit', greatest(1, least(50000, (p ->> 'daily_limit')::int))); end if;
  if p ? 'goal_direct' then v := v || jsonb_build_object('goal_direct', greatest(0, (p ->> 'goal_direct')::int)); end if;
  if p ? 'goal_marketing' then v := v || jsonb_build_object('goal_marketing', greatest(0, (p ->> 'goal_marketing')::int)); end if;
  if p ? 'postal_address' then v := v || jsonb_build_object('postal_address', left(trim(p ->> 'postal_address'), 300)); end if;
  if p ? 'marketing_paused' then v := v || jsonb_build_object('marketing_paused', (p ->> 'marketing_paused')::boolean); end if;
  if p ? 'marketers' and jsonb_typeof(p -> 'marketers') = 'array' then v := v || jsonb_build_object('marketers', p -> 'marketers'); end if;
  update public.cvn_settings set value = value || v where key = 'mail';
end $$;

-- Marketing ---------------------------------------------------------------------------------------------------------
create function public.mail_add_contact(p_email text, p_name text, p_source text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.mail_can_market() then raise exception 'Not allowed'; end if;
  if length(trim(coalesce(p_source, ''))) < 3 then raise exception 'Write down how this person agreed to get our news.'; end if;
  insert into public.mail_contacts (email, name, source, added_by) values (lower(trim(p_email)), trim(coalesce(p_name, '')), trim(p_source), auth.uid());
exception when unique_violation then raise exception 'That person is already on the list, or has unsubscribed.';
  when check_violation then raise exception 'That email address does not look right.';
end $$;
create function public.mail_unsubscribe(p_token uuid) returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.mail_contacts set unsubscribed_at = coalesce(unsubscribed_at, now()) where token = p_token;
  if not found then return false; end if;
  update public.mail_messages set status = 'cancelled' where status = 'queued' and kind = 'marketing' and contact_id = (select id from public.mail_contacts where token = p_token);
  return true;
end $$;
create function public.mail_send_campaign(p_campaign uuid) returns int language plpgsql security definer set search_path = public as $$
declare c public.mail_campaigns; a uuid; n int;
begin
  if not public.cvn_is_master() then raise exception 'The Owner or Admin Executive sends campaigns.'; end if;
  if not coalesce((public.mail_setting('connected'))::boolean, false) then raise exception 'Outside email is not switched on yet.'; end if;
  if coalesce((public.mail_setting('marketing_paused'))::boolean, false) then raise exception 'Marketing is paused. Review the spam number first.'; end if;
  if length(coalesce(public.mail_setting('postal_address') #>> '{}', '')) < 10 then raise exception 'Add the firm''s mailing address in Settings first. The law requires it on marketing email.'; end if;
  select * into c from public.mail_campaigns where id = p_campaign for update;
  if c.id is null or c.status not in ('draft', 'ready') then raise exception 'That campaign has already gone out.'; end if;
  select id into a from public.mail_accounts where kind = 'marketing' and active limit 1;
  insert into public.mail_messages (account_id, campaign_id, contact_id, direction, kind, status, counterpart, counterpart_name, subject, body, created_by)
  select a, c.id, k.id, 'out', 'marketing', 'queued', k.email, k.name, c.subject, c.body, auth.uid() from public.mail_contacts k
  where k.unsubscribed_at is null and not exists (select 1 from public.mail_suppressions s where s.email = k.email);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'There is nobody on the list to send to yet.'; end if;
  update public.mail_campaigns set status = 'sending', sent_by = auth.uid(), sent_at = now() where id = c.id;
  return n;
end $$;

-- Delivery (used only by the mail-worker and mail-webhook functions) ---------------------------------------------------
create function public.mail_spam_rate() returns numeric language sql stable security definer set search_path = public as $$
  select case when count(*) filter (where delivered_at is not null or complained_at is not null) > 0
    then round(100.0 * count(*) filter (where complained_at is not null) / count(*) filter (where delivered_at is not null or complained_at is not null), 3) end
  from public.mail_messages where direction = 'out' and sent_at > now() - interval '30 days' $$;
create function public.mail_claim(p_max int) returns setof public.mail_messages language plpgsql security definer set search_path = public as $$
declare lim int; used int; room int; n int; paused boolean := coalesce((public.mail_setting('marketing_paused'))::boolean, false);
begin
  perform pg_advisory_xact_lock(724001);
  lim := coalesce((public.mail_setting('daily_limit'))::int, 100);
  select count(*) into used from public.mail_messages where (direction = 'out' and coalesce(sent_at, claimed_at) > now() - interval '24 hours' and status in ('sent', 'sending'))
    or (direction = 'in' and status = 'received' and created_at > now() - interval '24 hours');
  room := least(p_max, lim - used);
  if room <= 0 then return; end if;
  return query update public.mail_messages set status = 'sending', claimed_at = now(), attempts = attempts + 1 where id in (
    select id from public.mail_messages where kind = 'direct' and direction = 'out' and (status = 'queued' or (status = 'sending' and claimed_at < now() - interval '10 minutes')) and attempts < 5 order by created_at limit room for update skip locked) returning *;
  get diagnostics n = row_count;
  -- Marketing waits its turn and always leaves a fifth of the day's allowance for people writing to people.
  room := least(p_max - n, lim - used - n - ceil(lim * 0.2)::int);
  if paused or room <= 0 then return; end if;
  return query update public.mail_messages m set status = 'sending', claimed_at = now(), attempts = attempts + 1 where m.id in (
    select q.id from public.mail_messages q join public.mail_contacts k on k.id = q.contact_id and k.unsubscribed_at is null
    where q.kind = 'marketing' and (q.status = 'queued' or (q.status = 'sending' and q.claimed_at < now() - interval '10 minutes')) and q.attempts < 5 order by q.created_at limit room for update of q skip locked) returning m.*;
end $$;
create function public.mail_event(p_provider text, p_type text, p_at timestamptz) returns void language plpgsql security definer set search_path = public as $$
declare e text;
begin
  update public.mail_messages set
    delivered_at = case when p_type = 'delivered' then coalesce(delivered_at, p_at) else delivered_at end,
    bounced_at = case when p_type = 'bounced' then coalesce(bounced_at, p_at) else bounced_at end,
    complained_at = case when p_type = 'complained' then coalesce(complained_at, p_at) else complained_at end
  where provider_id = p_provider and direction = 'out' returning counterpart into e;
  if e is null or p_type not in ('bounced', 'complained') then return; end if;
  insert into public.mail_suppressions (email, reason) values (e, case p_type when 'bounced' then 'bounce' else 'complaint' end)
    on conflict (email) do update set reason = case when excluded.reason = 'complaint' then 'complaint' else mail_suppressions.reason end;
  if p_type = 'complained' then
    update public.mail_contacts set unsubscribed_at = coalesce(unsubscribed_at, now()) where email = e;
    update public.mail_messages set status = 'cancelled' where counterpart = e and status = 'queued';
    if public.mail_spam_rate() >= 0.3 then update public.cvn_settings set value = value || '{"marketing_paused": true}'::jsonb where key = 'mail'; end if;
    perform public.cvn_notify(array['owner', 'admin_assistant'], 'mail', '⚠ Someone marked our email as spam', 'Spam number is now ' || coalesce(public.mail_spam_rate(), 0) || '%. Look at what they were sent.', '/mail/compliance');
  end if;
end $$;

-- Daily check and metrics ----------------------------------------------------------------------------------------------
create function public.mail_save_check(p_items text[], p_gmail numeric, p_note text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.cvn_is_team() then raise exception 'Not allowed'; end if;
  insert into public.mail_checks (day, user_id, items, gmail_rate, note)
  values (public.mail_today(), auth.uid(), p_items, case when public.cvn_is_master() then p_gmail end, left(p_note, 1000))
  on conflict (day, user_id) do update set items = excluded.items, gmail_rate = excluded.gmail_rate, note = excluded.note, updated_at = now();
end $$;
create function public.mail_metrics(p_days int default 14) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s jsonb; d date := public.mail_today(); r jsonb;
begin
  if not public.cvn_is_team() then raise exception 'Not allowed'; end if;
  select value into s from public.cvn_settings where key = 'mail';
  with days as (select generate_series(d - (least(greatest(p_days, 1), 90) - 1), d, interval '1 day')::date as day),
  o as (select (coalesce(sent_at, created_at) at time zone 'America/Chicago')::date as day, * from public.mail_messages where created_at > now() - interval '100 days'),
  per as (select days.day,
      count(o.id) filter (where direction = 'out' and kind = 'direct' and status = 'sent') as direct,
      count(o.id) filter (where direction = 'out' and kind = 'marketing' and status = 'sent') as marketing,
      count(o.id) filter (where direction = 'out' and status = 'internal') as inside,
      count(o.id) filter (where direction = 'in') as received,
      count(o.id) filter (where complained_at is not null) as spam, count(o.id) filter (where bounced_at is not null) as bounced
    from days left join o on o.day = days.day group by days.day)
  select jsonb_build_object('today', (select to_jsonb(per) from per where day = d), 'days', (select jsonb_agg(to_jsonb(per) order by day) from per)) into r;
  return r || jsonb_build_object(
    'connected', coalesce((s ->> 'connected')::boolean, false), 'daily_limit', (s ->> 'daily_limit')::int, 'goal_direct', (s ->> 'goal_direct')::int, 'goal_marketing', (s ->> 'goal_marketing')::int,
    'marketing_paused', coalesce((s ->> 'marketing_paused')::boolean, false),
    'spam_rate', public.mail_spam_rate(),
    'spam_30', (select count(*) from public.mail_messages where complained_at is not null and sent_at > now() - interval '30 days'),
    'delivered_30', (select count(*) from public.mail_messages where delivered_at is not null and sent_at > now() - interval '30 days'),
    'bounced_30', (select count(*) from public.mail_messages where bounced_at is not null and sent_at > now() - interval '30 days'),
    'waiting', (select count(*) from public.mail_messages where status = 'queued'),
    'gmail_rate', (select gmail_rate from public.mail_checks where gmail_rate is not null order by day desc, updated_at desc limit 1),
    'gmail_day', (select day from public.mail_checks where gmail_rate is not null order by day desc limit 1),
    'checks', (select count(*) from public.mail_checks where day = d),
    'team', (select count(*) from public.profiles p where public.cvn_is_team(p.id)),
    'mine', exists (select 1 from public.mail_checks where day = d and user_id = auth.uid()));
end $$;

-- Every product and service on one board: what is new, what we are working on, what is waiting and what is done.
create function public.cvn_work_metrics() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare money boolean := public.cvn_is_desk();
begin
  if not public.cvn_is_team() then raise exception 'Not allowed'; end if;
  return jsonb_build_object(
    'services', (select coalesce(jsonb_agg(to_jsonb(z) order by z.working desc, z.fresh desc, z.name), '[]') from (
      select n.name, coalesce(max(s.department), 'Other work') as department,
        (select count(*) from public.service_requests q where lower(trim(q.service_name)) = lower(n.name) and q.status in ('new', 'in_talks')) as fresh,
        count(p.id) filter (where p.status in ('intake', 'planning', 'in_progress', 'review')) as working,
        round(avg(p.progress) filter (where p.status in ('intake', 'planning', 'in_progress', 'review'))) as progress,
        count(p.id) filter (where p.status not in ('delivered', 'cancelled') and p.due_date < public.mail_today()) as late,
        count(p.id) filter (where p.status = 'on_hold') as waiting, count(p.id) filter (where p.status = 'delivered') as done
      from (select name from public.cvn_services where active union select coalesce(nullif(trim(service), ''), 'No service named') from public.projects p2
              where not exists (select 1 from public.cvn_services c where lower(c.name) = lower(trim(p2.service)))) n
      left join public.cvn_services s on s.name = n.name
      left join public.projects p on lower(coalesce(nullif(trim(p.service), ''), 'No service named')) = lower(n.name)
      group by n.name) z),
    'books', (select coalesce(jsonb_object_agg(status, c), '{}') from (select status, count(*) c from public.books group by status) b),
    'releases', (select coalesce(jsonb_object_agg(status, c), '{}') from (select status, count(*) c from public.cvn_releases group by status) b),
    'website', (select coalesce(jsonb_object_agg(kind, jsonb_build_object('week', w, 'open', o)), '{}') from (
      select kind, count(*) filter (where created_at > now() - interval '7 days') w, count(*) filter (where not handled) o from public.cvn_site_messages group by kind) b),
    'tasks', (select jsonb_build_object('open', count(*) filter (where completed_on is null), 'late', count(*) filter (where completed_on is null and due_date < public.mail_today()), 'done_week', count(*) filter (where completed_on > public.mail_today() - 7)) from public.se_tasks),
    'invoices', case when money then (select jsonb_build_object('unpaid', count(*) filter (where status = 'sent'), 'paid_30', count(*) filter (where status = 'paid' and paid_at > now() - interval '30 days')) from public.invoices) end);
end $$;

-- Lock down: nothing for signed-out visitors except the unsubscribe link; delivery functions are for the server only.
revoke execute on function public.mail_today(), public.mail_setting(text), public.cvn_is_team(uuid), public.mail_can_use(uuid, uuid), public.mail_can_market(uuid), public.mail_notify_in(), public.mail_send(uuid, text, text, text),
  public.mail_to_office(text, text), public.mail_mark_read(uuid, text), public.mail_unread(), public.mail_give_address(uuid, text, text), public.mail_set_active(uuid, boolean), public.mail_save_settings(jsonb), public.mail_add_contact(text, text, text),
  public.mail_unsubscribe(uuid), public.mail_send_campaign(uuid), public.mail_spam_rate(), public.mail_claim(int), public.mail_event(text, text, timestamptz), public.mail_save_check(text[], numeric, text), public.mail_metrics(int), public.cvn_work_metrics() from public, anon, authenticated;
grant execute on function public.mail_today(), public.cvn_is_team(uuid), public.mail_can_use(uuid, uuid), public.mail_can_market(uuid), public.mail_send(uuid, text, text, text), public.mail_to_office(text, text), public.mail_mark_read(uuid, text),
  public.mail_unread(), public.mail_give_address(uuid, text, text), public.mail_set_active(uuid, boolean), public.mail_save_settings(jsonb), public.mail_add_contact(text, text, text), public.mail_send_campaign(uuid),
  public.mail_save_check(text[], numeric, text), public.mail_metrics(int), public.cvn_work_metrics() to authenticated;
grant execute on function public.mail_unsubscribe(uuid) to anon, authenticated;
grant execute on function public.mail_setting(text), public.mail_claim(int), public.mail_event(text, text, timestamptz), public.mail_spam_rate() to service_role;

-- Key requests that arrive with a referral code show as a lead for the code holder (without the person's name).
create or replace function public.referral_on_waitlist() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.referral_events (code_id, kind, description, external_ref)
  select c.id, 'lead', 'Asked for a key', 'waitlist:' || new.id from public.referral_codes c where c.code = lower(trim(new.ref)) and c.status = 'active' on conflict do nothing;
  return null;
exception when others then return null;
end $$;
revoke execute on function public.referral_on_waitlist() from public, anon, authenticated;
create trigger zy_referral_on_waitlist after insert on public.cvn_waitlist for each row when (new.ref is not null) execute function public.referral_on_waitlist();

-- Every minute, wake the mail worker, but only while something is waiting and outside email is switched on.
select cron.schedule('mail_worker_minute', '* * * * *',
  (select replace(replace(command, 'referral-sync', 'mail-worker'), 'body := ''{}''::jsonb)', 'body := ''{}''::jsonb) where coalesce((public.mail_setting(''connected''))::boolean, false) and exists (select 1 from public.mail_messages where status in (''queued'', ''sending''))') from cron.job where jobname = 'referral_sync_hourly'));
