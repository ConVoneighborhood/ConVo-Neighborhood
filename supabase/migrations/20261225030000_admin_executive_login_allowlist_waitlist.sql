-- 1. Admin Executive (account type key stays admin_assistant) has full access, the same as the Owner.
create or replace function public.cvn_is_master(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved'
                 and (account_type in ('owner', 'admin_assistant') or is_master));
$$;
create or replace function public.is_owner_or_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved'
                 and (account_type in ('owner', 'admin', 'admin_assistant') or is_master));
$$;

-- 2. Login is in testing: only accounts on this list can sign in or create an account.
create table if not exists public.cvn_login_allowlist (
  email text primary key check (email = lower(email)),
  note text,
  added_at timestamptz not null default now()
);
alter table public.cvn_login_allowlist enable row level security;
drop policy if exists allowlist_master on public.cvn_login_allowlist;
create policy allowlist_master on public.cvn_login_allowlist for all to authenticated
  using (public.cvn_is_master()) with check (public.cvn_is_master());
insert into public.cvn_login_allowlist (email, note) values
  ('convoneighborhood@gmail.com', 'ConVo Neighborhood (Owner)'),
  ('bookingministermcneece@gmail.com', 'Minister McNeece'),
  ('bookministeryeboah@gmail.com', 'Minister Yeboah (Admin Executive)'),
  ('ayizemc@gmail.com', 'Ayize'),
  ('bookministerchiedozie@gmail.com', 'Minister Chiedozie')
on conflict do nothing;

create or replace function public.cvn_login_open(p_email text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cvn_login_allowlist where email = lower(trim(p_email)))
$$;
grant execute on function public.cvn_login_open(text) to authenticated;

create or replace function public.cvn_block_new_signups()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.cvn_login_open(new.email) then
    raise exception 'Accounts are coming soon. Join the waiting list at convoneighborhood.com.';
  end if;
  return new;
end $$;
drop trigger if exists aa_block_new_signups on auth.users;
create trigger aa_block_new_signups before insert on auth.users
  for each row execute function public.cvn_block_new_signups();

-- 3. Waiting list: anyone can add themselves; only the desk can read it.
create table if not exists public.cvn_waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name text check (name is null or length(name) <= 120),
  interest text check (interest in ('neighbor', 'kinfolk', 'resident', 'job_seeker')),
  note text check (note is null or length(note) <= 1000),
  ref text check (ref is null or length(ref) <= 40),
  source text check (source is null or length(source) <= 40),
  contacted boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists cvn_waitlist_email_interest on public.cvn_waitlist (lower(email), coalesce(interest, ''));
alter table public.cvn_waitlist enable row level security;
drop policy if exists waitlist_join on public.cvn_waitlist;
create policy waitlist_join on public.cvn_waitlist for insert to anon, authenticated with check (contacted = false);
drop policy if exists waitlist_desk on public.cvn_waitlist;
create policy waitlist_desk on public.cvn_waitlist for select to authenticated using (public.cvn_is_desk());
drop policy if exists waitlist_desk_update on public.cvn_waitlist;
create policy waitlist_desk_update on public.cvn_waitlist for update to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());
grant insert on public.cvn_waitlist to anon, authenticated;

create or replace function public.cvn_waitlist_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.cvn_notify(array['owner', 'admin_assistant'], 'waitlist', 'New waiting list sign-up',
    coalesce(new.name || ' · ', '') || new.email || coalesce(' · ' || new.interest, ''), '/admin');
  return new;
exception when others then return new;
end $$;
drop trigger if exists cvn_waitlist_notify on public.cvn_waitlist;
create trigger cvn_waitlist_notify after insert on public.cvn_waitlist
  for each row execute function public.cvn_waitlist_notify();
