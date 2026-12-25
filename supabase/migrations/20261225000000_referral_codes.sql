-- Branded referral codes: brandambassador-4440, resident-4441, neighbor-4442 ...
-- One central number sequence for every role, starting at 4440. Numbers are never reused:
-- codes are retired, never deleted, and the sequence only moves forward.

create sequence if not exists public.referral_code_seq start with 4440 increment by 1 minvalue 4440 no cycle;

create table if not exists public.referral_codes (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique,
  role text not null check (role in ('brandambassador', 'resident', 'neighbor', 'kinfolk', 'partner', 'contractor', 'team')),
  code text not null unique,
  user_id uuid not null unique references public.profiles (id) on delete restrict,
  full_name text not null,
  status text not null default 'active' check (status in ('active', 'retired')),
  visits bigint not null default 0,
  issued_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  constraint referral_code_format check (code = role || '-' || number::text)
);

create table if not exists public.referral_events (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.referral_codes (id) on delete restrict,
  kind text not null check (kind in ('signup', 'lead', 'purchase')),
  user_id uuid references public.profiles (id) on delete set null,
  customer_name text,
  customer_email text,
  description text,
  amount_cents bigint check (amount_cents is null or amount_cents >= 0),
  external_ref text,
  reward_cents bigint check (reward_cents is null or reward_cents >= 0),
  reward_status text not null default 'pending' check (reward_status in ('pending', 'approved', 'paid', 'void')),
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists referral_events_code_idx on public.referral_events (code_id, created_at desc);

alter table public.referral_codes enable row level security;
alter table public.referral_events enable row level security;

drop policy if exists referral_codes_read on public.referral_codes;
create policy referral_codes_read on public.referral_codes for select to authenticated
  using (user_id = auth.uid() or public.cvn_is_desk());
drop policy if exists referral_codes_desk on public.referral_codes;
create policy referral_codes_desk on public.referral_codes for update to authenticated
  using (public.cvn_is_desk()) with check (public.cvn_is_desk());

drop policy if exists referral_events_read on public.referral_events;
create policy referral_events_read on public.referral_events for select to authenticated
  using (public.cvn_is_desk() or exists (select 1 from public.referral_codes c where c.id = code_id and c.user_id = auth.uid()));
drop policy if exists referral_events_desk on public.referral_events;
create policy referral_events_desk on public.referral_events for all to authenticated
  using (public.cvn_is_desk()) with check (public.cvn_is_desk());

-- Codes can't be renumbered, re-owned or deleted.
create or replace function public.referral_code_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Referral codes are never deleted. Retire it instead.'; end if;
  if new.number is distinct from old.number or new.code is distinct from old.code or new.role is distinct from old.role
     or new.user_id is distinct from old.user_id then
    raise exception 'A referral code stays with its person and number for good.';
  end if;
  if new.status = 'retired' and old.status <> 'retired' then new.retired_at := now(); end if;
  return new;
end $$;
drop trigger if exists referral_code_guard on public.referral_codes;
create trigger referral_code_guard before update or delete on public.referral_codes
  for each row execute function public.referral_code_guard();

-- The role word in the code, from the person's account.
create or replace function public.referral_role_for(uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when p.account_type = 'kinfolk' and k.partner_type = 'brand_ambassador' then 'brandambassador'
    when p.account_type = 'resident' then 'resident'
    when p.account_type in ('neighbor', 'job_seeker') then 'neighbor'
    when p.account_type = 'kinfolk' then 'kinfolk'
    else 'team'
  end
  from public.profiles p left join public.kinfolk_profiles k on k.user_id = p.id
  where p.id = uid
$$;

-- Issue (or return) a person's code. Brand Ambassadors, Residents and Neighbors can get their own;
-- the Owner and desk can issue one to anyone who is approved.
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
  if target = auth.uid() and not public.cvn_is_desk() and r not in ('brandambassador', 'resident', 'neighbor') then
    raise exception 'Referral codes are for Brand Ambassadors, Residents and Neighbors. Ask the firm to issue yours.';
  end if;
  n := nextval('public.referral_code_seq');
  insert into public.referral_codes (number, role, code, user_id, full_name, issued_by)
  values (n, r, r || '-' || n, target, coalesce(nullif(p.professional_name, ''), p.email), auth.uid())
  returning * into c;
  return c;
end $$;
grant execute on function public.cvn_referral_code(uuid) to authenticated;

-- Anyone visiting with ?ref=<code> adds one visit to an active code (nothing else is stored).
create or replace function public.cvn_referral_visit(p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.referral_codes set visits = visits + 1 where code = lower(trim(p_code)) and status = 'active';
  return found;
end $$;
grant execute on function public.cvn_referral_visit(text) to anon, authenticated;

-- Sign-ups that arrive with a code (saved in the sign-up details as "ref") are credited to it.
create or replace function public.referral_on_signup()
returns trigger language plpgsql security definer set search_path = public as $$
declare c public.referral_codes; v text := lower(trim(coalesce(new.raw_user_meta_data ->> 'ref', '')));
begin
  if v = '' then return new; end if;
  select * into c from public.referral_codes where code = v and status = 'active';
  if found and c.user_id <> new.id then
    insert into public.referral_events (code_id, kind, user_id, customer_name, customer_email, description)
    values (c.id, 'signup', case when exists (select 1 from public.profiles where id = new.id) then new.id end,
            nullif(new.raw_user_meta_data ->> 'professional_name', ''), new.email, 'Created a digital key');
    perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'referral', 'New sign-up from referral code ' || c.code,
      coalesce(nullif(new.raw_user_meta_data ->> 'professional_name', ''), new.email), '/referrals');
  end if;
  return new;
exception when others then
  return new; -- never block a sign-up because of referral tracking
end $$;
drop trigger if exists zz_referral_on_signup on auth.users;
create trigger zz_referral_on_signup after insert on auth.users
  for each row execute function public.referral_on_signup();

-- Totals for the person's own page and for the firm.
create or replace function public.cvn_referral_stats()
returns table (code_id uuid, code text, full_name text, role text, status text, visits bigint, signups bigint, leads bigint,
  purchases bigint, sales_cents bigint, rewards_pending_cents bigint, rewards_paid_cents bigint, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.code, c.full_name, c.role, c.status, c.visits,
    count(*) filter (where e.kind = 'signup'), count(*) filter (where e.kind = 'lead'), count(*) filter (where e.kind = 'purchase'),
    coalesce(sum(e.amount_cents) filter (where e.kind = 'purchase' and e.reward_status <> 'void'), 0),
    coalesce(sum(e.reward_cents) filter (where e.reward_status in ('pending', 'approved')), 0),
    coalesce(sum(e.reward_cents) filter (where e.reward_status = 'paid'), 0),
    c.created_at
  from public.referral_codes c left join public.referral_events e on e.code_id = c.id
  where c.user_id = auth.uid() or public.cvn_is_desk()
  group by c.id
  order by c.number
$$;
grant execute on function public.cvn_referral_stats() to authenticated;
