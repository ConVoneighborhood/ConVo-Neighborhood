-- Meetings v2: join links, meetings that end on their own, instant meetings, and meeting transcripts.

-- 1. Join by link: any approved member who has the link can join (on by default; the host can turn it off).
alter table public.meetings add column if not exists link_join boolean not null default true;
alter table public.meetings add column if not exists last_seen_at timestamptz;

create or replace function public.meet_can_join(p_meeting uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved') and exists (
    select 1 from public.meetings mt where mt.id = p_meeting and mt.status <> 'cancelled' and (
      mt.host_id = uid
      or mt.link_join
      or exists (select 1 from public.meeting_invites i where i.meeting_id = mt.id and i.user_id = uid)
      or (mt.conversation_id is not null and public.chat_is_member(mt.conversation_id, uid))
      or public.cvn_is_master(uid)));
$$;

-- Was this person part of the meeting (host, invited, joined by link, chat member, or master)? Used for transcripts.
create or replace function public.meet_is_part(p_meeting uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.meetings mt where mt.id = p_meeting and (
      mt.host_id = uid
      or exists (select 1 from public.meeting_invites i where i.meeting_id = mt.id and i.user_id = uid)
      or (mt.conversation_id is not null and public.chat_is_member(mt.conversation_id, uid))))
    or public.cvn_is_master(uid);
$$;

-- 2. Meetings end on their own: rooms with nobody in them for 5 minutes are marked ended.
create or replace function public.meet_tidy()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.meetings set status = 'ended', ended_at = coalesce(last_seen_at, started_at, now())
  where status = 'live' and coalesce(last_seen_at, started_at, created_at) < now() - interval '5 minutes';
  get diagnostics n = row_count;
  return n;
end $$;

-- Someone opened the room: it goes live, they are added to the meeting (so it shows in their list and they get the transcript).
create or replace function public.meet_join(p_meeting uuid)
returns void language plpgsql security definer set search_path = public as $$
declare mt public.meetings; who text;
begin
  select * into mt from public.meetings where id = p_meeting;
  if mt.id is null or not public.meet_can_join(p_meeting) then raise exception 'Not allowed'; end if;
  if mt.status = 'ended' then raise exception 'This meeting has ended'; end if;
  insert into public.meeting_invites (meeting_id, user_id, response, joined_at) values (p_meeting, auth.uid(), 'yes', now())
  on conflict (meeting_id, user_id) do update set joined_at = coalesce(public.meeting_invites.joined_at, now());
  if mt.status <> 'live' then
    update public.meetings set status = 'live', started_at = now(), last_seen_at = now() where id = p_meeting;
    if mt.kind = 'scheduled' then
      select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
      insert into public.notifications (user_id, kind, title, link)
      select i.user_id, 'meeting', '🔴 ' || mt.title || ' has started', '/meet/' || p_meeting
      from public.meeting_invites i where i.meeting_id = p_meeting and i.user_id <> auth.uid();
    end if;
  else
    update public.meetings set last_seen_at = now() where id = p_meeting;
  end if;
end $$;

-- Heartbeat from people in the room (every minute).
create or replace function public.meet_ping(p_meeting uuid)
returns void language sql security definer set search_path = public as $$
  update public.meetings set last_seen_at = now() where id = p_meeting and status = 'live' and public.meet_can_join(p_meeting);
$$;

-- Someone left. If they were the last one in the room, the meeting ends.
create or replace function public.meet_leave(p_meeting uuid, p_alone boolean)
returns void language plpgsql security definer set search_path = public as $$
declare mt public.meetings;
begin
  select * into mt from public.meetings where id = p_meeting;
  if mt.id is null or not public.meet_is_part(p_meeting) then return; end if;
  if p_alone and mt.status = 'live' then
    update public.meetings set status = 'ended', ended_at = now() where id = p_meeting;
    if mt.conversation_id is not null then
      insert into public.messages (conversation_id, sender_id, kind, body, meeting_id)
      values (mt.conversation_id, auth.uid(), 'system', '📹 Call ended · ' || greatest(1, round(extract(epoch from (now() - coalesce(mt.started_at, now()))) / 60))::int || ' min', p_meeting);
    end if;
  end if;
end $$;

-- Start a meeting right now and get a link to share (invitees optional).
create or replace function public.meet_instant(p_title text, p_invitees uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; m uuid; who text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and status = 'approved') then raise exception 'Not allowed'; end if;
  foreach m in array coalesce(p_invitees, '{}') loop
    if not public.chat_can_contact(auth.uid(), m) then raise exception 'One of the invitees can''t be invited from your account'; end if;
  end loop;
  select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
  insert into public.meetings (title, host_id, kind, status, scheduled_for, started_at, last_seen_at, duration_minutes)
  values (coalesce(nullif(trim(p_title), ''), who || '''s meeting'), auth.uid(), 'scheduled', 'live', now(), now(), now(), 60) returning id into v;
  insert into public.meeting_invites (meeting_id, user_id, response, joined_at) values (v, auth.uid(), 'yes', now());
  insert into public.meeting_invites (meeting_id, user_id) select v, x from unnest(coalesce(p_invitees, '{}')) x where x <> auth.uid() on conflict do nothing;
  insert into public.notifications (user_id, kind, title, link)
  select x, 'meeting', '🔴 ' || who || ' is inviting you to a meeting now', '/meet/' || v from unnest(coalesce(p_invitees, '{}')) x where x <> auth.uid();
  return v;
end $$;

-- Scheduling: invitees are now optional (you can share the link instead).
create or replace function public.meet_schedule(p_title text, p_agenda text, p_when timestamptz, p_minutes int, p_invitees uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; m uuid; who text;
begin
  if coalesce(trim(p_title), '') = '' then raise exception 'Give the meeting a title'; end if;
  if p_when is null then raise exception 'Pick a date and time'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and status = 'approved') then raise exception 'Not allowed'; end if;
  foreach m in array coalesce(p_invitees, '{}') loop
    if not public.chat_can_contact(auth.uid(), m) then raise exception 'One of the invitees can''t be invited from your account'; end if;
  end loop;
  insert into public.meetings (title, agenda, host_id, kind, scheduled_for, duration_minutes)
  values (trim(p_title), nullif(trim(p_agenda), ''), auth.uid(), 'scheduled', p_when, coalesce(p_minutes, 30)) returning id into v;
  insert into public.meeting_invites (meeting_id, user_id, response) values (v, auth.uid(), 'yes');
  insert into public.meeting_invites (meeting_id, user_id) select v, x from unnest(coalesce(p_invitees, '{}')) x where x <> auth.uid() on conflict do nothing;
  select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, title, body, link)
  select x, 'meeting', '🗓 ' || who || ' invited you: ' || trim(p_title), to_char(p_when at time zone 'UTC', 'Dy Mon DD, HH24:MI') || ' UTC', '/meet/' || v
  from unnest(coalesce(p_invitees, '{}')) x where x <> auth.uid();
  return v;
end $$;

-- 3. Transcripts: each person's device writes down what they say; everyone who was part of the meeting can read it.
create table if not exists public.meeting_transcript (
  id bigserial primary key,
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null default auth.uid(),
  speaker text not null,
  body text not null check (char_length(body) between 1 and 2000),
  said_at timestamptz not null default now()
);
create index if not exists meeting_transcript_meeting on public.meeting_transcript (meeting_id, said_at);
alter table public.meeting_transcript enable row level security;
drop policy if exists transcript_read on public.meeting_transcript;
create policy transcript_read on public.meeting_transcript for select to authenticated using (public.meet_is_part(meeting_id));
drop policy if exists transcript_write on public.meeting_transcript;
create policy transcript_write on public.meeting_transcript for insert to authenticated
  with check (user_id = auth.uid() and public.meet_is_part(meeting_id)
    and exists (select 1 from public.meetings mt where mt.id = meeting_id and mt.status = 'live'));
drop policy if exists transcript_host_delete on public.meeting_transcript;
create policy transcript_host_delete on public.meeting_transcript for delete to authenticated
  using (exists (select 1 from public.meetings mt where mt.id = meeting_id and mt.host_id = auth.uid()));
drop policy if exists master_all on public.meeting_transcript;
create policy master_all on public.meeting_transcript for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());
grant select, insert, delete on public.meeting_transcript to authenticated;
grant usage on sequence public.meeting_transcript_id_seq to authenticated;

-- 4. Meeting list with link setting, end time and transcript size.
drop function if exists public.meet_list();
create function public.meet_list()
returns table (id uuid, title text, agenda text, kind text, status text, scheduled_for timestamptz, duration_minutes int, host_id uuid, host text,
  conversation_id uuid, invitees text, my_response text, started_at timestamptz, notes text, transcript_url text,
  ended_at timestamptz, link_join boolean, transcript_lines int)
language sql stable security definer set search_path = public as $$
  select mt.id, mt.title, mt.agenda, mt.kind, mt.status, mt.scheduled_for, mt.duration_minutes, mt.host_id, coalesce(h.professional_name, h.email),
    mt.conversation_id,
    (select string_agg(coalesce(p.professional_name, p.email) || case i.response when 'yes' then ' ✓' when 'no' then ' ✗' when 'maybe' then ' ?' else '' end, ', ')
       from public.meeting_invites i join public.profiles p on p.id = i.user_id where i.meeting_id = mt.id),
    (select response from public.meeting_invites i where i.meeting_id = mt.id and i.user_id = auth.uid()),
    mt.started_at, mt.notes, mt.transcript_url, mt.ended_at, mt.link_join,
    (select count(*)::int from public.meeting_transcript t where t.meeting_id = mt.id)
  from public.meetings mt left join public.profiles h on h.id = mt.host_id
  where public.meet_is_part(mt.id) and (mt.host_id = auth.uid() or exists (select 1 from public.meeting_invites i where i.meeting_id = mt.id and i.user_id = auth.uid())
    or (mt.conversation_id is not null and public.chat_is_member(mt.conversation_id)))
  order by coalesce(mt.scheduled_for, mt.created_at) desc
  limit 200;
$$;

do $$ declare f text; begin
  foreach f in array array['meet_can_join(uuid, uuid)', 'meet_is_part(uuid, uuid)', 'meet_tidy()', 'meet_join(uuid)', 'meet_ping(uuid)',
    'meet_leave(uuid, boolean)', 'meet_instant(text, uuid[])', 'meet_schedule(text, text, timestamptz, int, uuid[])', 'meet_list()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Tidy up meetings that were left showing "Live".
select public.meet_tidy();
