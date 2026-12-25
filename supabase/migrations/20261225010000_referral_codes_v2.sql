-- Referral program v2
-- * Codes are per role and each role counts from 0: neighbor-0, neighbor-1 ..., kinfolk-0 ..., resident-0 ...
--   (Neighbors = customers, prospects and clients; Kinfolk = partners and brand ambassadors; Residents = contractors.)
--   The number doubles as the official head count of everyone who has signed up for a code in that role.
-- * A number is only ever given out once per role, even if the code is later retired.
-- * Rewards: a set percentage (10% to start, the Owner can change it) of every payment a referred buyer makes,
--   including every renewal of a managed plan, on any CVN platform that sells through the firm's Stripe.
-- No codes had been issued under v1, so the old single sequence is simply removed.

drop sequence if exists public.referral_code_seq;

alter table public.referral_codes drop constraint if exists referral_codes_number_key;
alter table public.referral_codes drop constraint if exists referral_codes_role_check;
alter table public.referral_codes add constraint referral_codes_role_check check (role in ('neighbor', 'kinfolk', 'resident', 'team'));
alter table public.referral_codes drop constraint if exists referral_codes_role_number_key;
alter table public.referral_codes add constraint referral_codes_role_number_key unique (role, number);
alter table public.referral_codes drop constraint if exists referral_codes_number_check;
alter table public.referral_codes add constraint referral_codes_number_check check (number >= 0);

-- One counter per role. Numbers only move forward and are never handed out twice.
create table if not exists public.referral_counters (
  role text primary key check (role in ('neighbor', 'kinfolk', 'resident', 'team')),
  next_number bigint not null default 0 check (next_number >= 0)
);
insert into public.referral_counters (role) values ('neighbor'), ('kinfolk'), ('resident'), ('team') on conflict do nothing;
alter table public.referral_counters enable row level security;
drop policy if exists referral_counters_read on public.referral_counters;
create policy referral_counters_read on public.referral_counters for select to authenticated using (public.cvn_is_desk());

-- Reward settings (the Owner can change the percentage on the Referrals page).
insert into public.cvn_settings (key, value) values ('referral', '{"percent": 10}'::jsonb)
on conflict (key) do nothing;

create or replace function public.referral_percent()
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> 'percent')::numeric from public.cvn_settings where key = 'referral'), 10)
$$;

create or replace function public.cvn_set_referral_percent(p numeric)
returns numeric language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner_or_admin() and not public.cvn_is_master() then raise exception 'Only the Owner or an Admin can change the reward'; end if;
  if p is null or p < 0 or p > 50 then raise exception 'Choose a percentage from 0 to 50'; end if;
  insert into public.cvn_settings (key, value) values ('referral', jsonb_build_object('percent', p))
  on conflict (key) do update set value = public.cvn_settings.value || jsonb_build_object('percent', p);
  return p;
end $$;
grant execute on function public.cvn_set_referral_percent(numeric) to authenticated;
grant execute on function public.referral_percent() to authenticated;

-- Every purchase or renewal gets the reward worked out automatically (the desk can still change it).
alter table public.referral_events add column if not exists reward_percent numeric;
drop index if exists referral_events_external_ref_key;
create unique index if not exists referral_events_external_ref_key on public.referral_events (external_ref) where external_ref is not null;

create or replace function public.referral_event_reward()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'purchase' and new.amount_cents is not null and new.reward_cents is null then
    new.reward_percent := public.referral_percent();
    new.reward_cents := round(new.amount_cents * new.reward_percent / 100.0);
  end if;
  return new;
end $$;
drop trigger if exists referral_event_reward on public.referral_events;
create trigger referral_event_reward before insert on public.referral_events
  for each row execute function public.referral_event_reward();

-- Stripe subscriptions that started with a code, so every renewal pays the code holder too.
create table if not exists public.referral_subscriptions (
  stripe_subscription_id text primary key,
  code_id uuid not null references public.referral_codes (id) on delete restrict,
  stripe_customer_id text,
  created_at timestamptz not null default now()
);
alter table public.referral_subscriptions enable row level security;
drop policy if exists referral_subscriptions_desk on public.referral_subscriptions;
create policy referral_subscriptions_desk on public.referral_subscriptions for select to authenticated using (public.cvn_is_desk());

-- Role word from the account: Neighbors (and Job Seekers, who are Neighbors), Kinfolk, Residents; firm team = team.
create or replace function public.referral_role_for(uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when p.account_type in ('neighbor', 'job_seeker') then 'neighbor'
    when p.account_type = 'kinfolk' then 'kinfolk'
    when p.account_type = 'resident' then 'resident'
    else 'team'
  end
  from public.profiles p where p.id = uid
$$;

create or replace function public.cvn_referral_code(target uuid default auth.uid())
returns public.referral_codes language plpgsql security definer set search_path = public as $$
declare
  c public.referral_codes;
  p public.profiles;
  r text;
  n bigint;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if target <> auth.uid() and not public.cvn_is_desk() then raise exception 'Not allowed'; end if;
  select * into c from public.referral_codes where user_id = target;
  if found then return c; end if;
  select * into p from public.profiles where id = target;
  if not found or p.status <> 'approved' then raise exception 'The account must be approved first'; end if;
  r := public.referral_role_for(target);
  if target = auth.uid() and not public.cvn_is_desk() and r not in ('neighbor', 'kinfolk', 'resident') then
    raise exception 'Referral codes are for Neighbors, Kinfolk and Residents. Ask the firm to issue yours.';
  end if;
  -- Take the next unused number for this role (the row lock keeps two people from getting the same one).
  update public.referral_counters set next_number = next_number + 1 where role = r returning next_number - 1 into n;
  insert into public.referral_codes (number, role, code, user_id, full_name, issued_by)
  values (n, r, r || '-' || n, target, coalesce(nullif(p.professional_name, ''), p.email), auth.uid())
  returning * into c;
  return c;
end $$;

-- Head count per role: how many people have taken a code (active and retired) and how many are active.
create or replace function public.cvn_referral_headcount()
returns table (role text, issued bigint, active bigint)
language sql stable security definer set search_path = public as $$
  select r.role, r.next_number, (select count(*) from public.referral_codes c where c.role = r.role and c.status = 'active')
  from public.referral_counters r
  where public.cvn_is_desk()
  order by array_position(array['neighbor', 'kinfolk', 'resident', 'team'], r.role)
$$;
grant execute on function public.cvn_referral_headcount() to authenticated;
