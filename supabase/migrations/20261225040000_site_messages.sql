-- Website forms (contact, loyalty offer, career and Job Seeker applications) are saved here and the desk is alerted.
-- The public can only send, through cvn_site_message; only the desk can read.
create table if not exists public.cvn_site_messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('contact', 'loyalty', 'career', 'job_seeker')),
  name text not null check (length(name) between 1 and 200),
  email text check (email is null or (length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  phone text check (phone is null or length(phone) <= 60),
  subject text check (subject is null or length(subject) <= 300),
  body text not null check (length(body) between 1 and 20000),
  ref text check (ref is null or length(ref) <= 40),
  handled boolean not null default false,
  created_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create index if not exists cvn_site_messages_created on public.cvn_site_messages (created_at desc);
alter table public.cvn_site_messages enable row level security;
revoke all on public.cvn_site_messages from anon, authenticated;
grant select, update (handled) on public.cvn_site_messages to authenticated;
drop policy if exists site_messages_desk on public.cvn_site_messages;
create policy site_messages_desk on public.cvn_site_messages for select to authenticated using (public.cvn_is_desk());
drop policy if exists site_messages_desk_update on public.cvn_site_messages;
create policy site_messages_desk_update on public.cvn_site_messages for update to authenticated
  using (public.cvn_is_desk()) with check (public.cvn_is_desk());

-- Returns true when saved. Returns false when too many arrive at once, and the website then offers email instead.
create or replace function public.cvn_site_message(
  p_kind text, p_name text, p_email text, p_phone text, p_subject text, p_body text, p_ref text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare e text := nullif(lower(trim(p_email)), ''); ph text := nullif(trim(p_phone), '');
begin
  if (select count(*) from public.cvn_site_messages where created_at > now() - interval '1 hour') >= 100
     or (select count(*) from public.cvn_site_messages where created_at > now() - interval '10 minutes'
         and (email = e or phone = ph)) >= 5 then
    return false;
  end if;
  insert into public.cvn_site_messages (kind, name, email, phone, subject, body, ref)
  values (p_kind, trim(p_name), e, ph, nullif(trim(p_subject), ''), trim(p_body), nullif(trim(p_ref), ''));
  begin
    perform public.cvn_notify(array['owner', 'admin_assistant'], 'site_message',
      case p_kind when 'contact' then '✉️ New website message' when 'loyalty' then '🎟 New loyalty registration'
        when 'career' then '🧰 New career application' else '🎯 New Job Seeker application' end,
      left(trim(p_name) || coalesce(' · ' || nullif(trim(p_subject), ''), ''), 300), '/admin/inbox');
  exception when others then null;
  end;
  return true;
end $$;
revoke all on function public.cvn_site_message(text, text, text, text, text, text, text) from public;
grant execute on function public.cvn_site_message(text, text, text, text, text, text, text) to anon, authenticated;
