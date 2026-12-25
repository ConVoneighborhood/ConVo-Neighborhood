-- Webinar mode, corrected transcripts and meeting summaries.
alter table public.meetings add column if not exists webinar boolean not null default false;

-- Host turns webinar mode on or off (audience watches; only the host and invited speakers talk).
create or replace function public.meet_set_webinar(p_meeting uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.meetings set webinar = coalesce(p_on, false)
   where id = p_meeting and (host_id = auth.uid() or public.cvn_is_master());
  if not found then raise exception 'Only the host can change this'; end if;
end $$;

-- One saved summary per meeting: the corrected transcript, the summary, action items and who it was sent to.
create table if not exists public.meeting_summary (
  meeting_id uuid primary key references public.meetings (id) on delete cascade,
  corrected text,
  summary text,
  action_items text,
  edited_by uuid references public.profiles (id) on delete set null default auth.uid(),
  sent_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.meeting_summary enable row level security;
drop policy if exists summary_read on public.meeting_summary;
create policy summary_read on public.meeting_summary for select to authenticated using (public.meet_is_part(meeting_id));
drop policy if exists summary_write on public.meeting_summary;
create policy summary_write on public.meeting_summary for all to authenticated
  using (exists (select 1 from public.meetings m where m.id = meeting_id and (m.host_id = auth.uid() or public.cvn_is_master())))
  with check (exists (select 1 from public.meetings m where m.id = meeting_id and (m.host_id = auth.uid() or public.cvn_is_master())));
grant select, insert, update, delete on public.meeting_summary to authenticated;

-- Host sends the summary: everyone who was part of the meeting gets a portal notification, and the host gets their emails.
create or replace function public.meet_send_summary(p_meeting uuid)
returns table (email text, name text) language plpgsql security definer set search_path = public as $$
declare m public.meetings;
begin
  select * into m from public.meetings where id = p_meeting;
  if m.id is null or not (m.host_id = auth.uid() or public.cvn_is_master()) then raise exception 'Only the host can send the summary'; end if;
  if not exists (select 1 from public.meeting_summary s where s.meeting_id = p_meeting and coalesce(s.summary, '') <> '') then
    raise exception 'Write or generate the summary first'; end if;
  update public.meeting_summary set sent_at = now() where meeting_id = p_meeting;
  create temp table if not exists _mt_people (uid uuid) on commit drop;
  delete from _mt_people;
  insert into _mt_people select distinct u from (
    select m.host_id u
    union select i.user_id from public.meeting_invites i where i.meeting_id = p_meeting
    union select t.user_id from public.meeting_transcript t where t.meeting_id = p_meeting and t.user_id is not null
  ) q where u is not null;
  insert into public.notifications (user_id, kind, title, body, link)
    select uid, 'meeting', '📝 Meeting summary: ' || m.title, 'See what was discussed and your action items.', '/meetings/' || p_meeting
    from _mt_people where uid <> auth.uid();
  return query select p.email, coalesce(p.professional_name, p.email) from _mt_people x join public.profiles p on p.id = x.uid where p.email is not null;
end $$;

revoke execute on function public.meet_set_webinar(uuid, boolean) from public, anon;
grant execute on function public.meet_set_webinar(uuid, boolean) to authenticated;
revoke execute on function public.meet_send_summary(uuid) from public, anon;
grant execute on function public.meet_send_summary(uuid) to authenticated;
