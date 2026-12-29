-- PENDING: not applied to the live database yet (waiting on the Owner to approve it in Supabase).
-- Waiting list sign-ups that arrive with a code also show as a lead for its holder (without the person's name).
create or replace function public.referral_on_waitlist()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.referral_events (code_id, kind, description, external_ref)
  select c.id, 'lead', 'Asked for a key', 'waitlist:' || new.id
  from public.referral_codes c where c.code = lower(trim(new.ref)) and c.status = 'active' on conflict do nothing;
  return null;
exception when others then return null;
end $$;
revoke execute on function public.referral_on_waitlist() from public, anon, authenticated;
drop trigger if exists zy_referral_on_waitlist on public.cvn_waitlist;
create trigger zy_referral_on_waitlist after insert on public.cvn_waitlist
  for each row when (new.ref is not null) execute function public.referral_on_waitlist();
