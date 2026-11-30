-- CVN Portal core: profiles, account types, sign-up trigger and Owner controls.
-- Runs before the onboarding migration.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  professional_name text,
  account_type text not null default 'neighbor',
  primary_position text,
  supervisor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Account types people may pick for themselves when they register.
-- Staff types (owner, part_owner, admin, admin_assistant, c_suite, board, mentor, supervisor)
-- are only ever given by the Owner or an Admin inside the portal.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_type text := coalesce(new.raw_user_meta_data ->> 'account_type', 'neighbor');
begin
  if v_type not in ('neighbor', 'resident', 'kinfolk', 'job_seeker') then v_type := 'neighbor'; end if;
  insert into public.profiles (id, email, professional_name, account_type)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'professional_name', split_part(new.email, '@', 1)), v_type)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_owner_or_admin(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and account_type in ('owner', 'admin'));
$$;

-- Only the Owner/Admin can change someone's account type or supervisor.
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_owner_or_admin() then
    if new.account_type is distinct from old.account_type or new.supervisor_id is distinct from old.supervisor_id
       or new.email is distinct from old.email or new.id is distinct from old.id then
      raise exception 'Only the Owner or an Admin can change account type or supervisor';
    end if;
  end if;
  -- Nobody but the Owner can create another Owner
  if new.account_type = 'owner' and old.account_type <> 'owner' and auth.uid() is not null
     and not exists (select 1 from public.profiles where id = auth.uid() and account_type = 'owner') then
    raise exception 'Only the Owner can make someone an Owner';
  end if;
  return new;
end $$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields before update on public.profiles
  for each row execute function public.protect_profile_fields();

drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_owner_or_admin());

drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_owner_or_admin())
  with check (id = auth.uid() or public.is_owner_or_admin());

-- Staff need to see names of the people they supervise (the onboarding migration adds that policy).
