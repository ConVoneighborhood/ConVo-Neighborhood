-- The firm's admin side (Owner, Admin, Admin Assistant, Part Owner, C-Suite) has every onboarding stage open.
create or replace function public.onb_admin_open(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p_user and status = 'approved'
    and account_type in ('owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite'));
$$;

create or replace function public.onb_stage_unlocked(p_user uuid, p_stage uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.onb_admin_open(p_user) or (
    ((select position from public.onboarding_stages where id = p_stage) <= 1
      or exists (select 1 from public.profiles where id = p_user and status = 'approved'))
    and not exists (
      select 1 from public.onboarding_stages prev
      where prev.position < (select position from public.onboarding_stages where id = p_stage)
        and not public.onb_stage_complete(p_user, prev.id)));
$$;
revoke execute on function public.onb_admin_open(uuid) from public, anon;
grant execute on function public.onb_admin_open(uuid) to authenticated;
