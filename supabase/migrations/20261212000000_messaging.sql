-- In-house messaging: direct & group chats, video calls and scheduled video meetings.
-- Who can contact whom follows System Setup → Portal Login Map ("Can Chat With").

-- 1. Who can contact whom -----------------------------------------------------------------
create or replace function public.chat_everyone(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved'
    and (account_type in ('owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite') or is_master));
$$;

create or replace function public.chat_can_contact(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  with pa as (select * from public.profiles where id = a), pb as (select * from public.profiles where id = b)
  select a <> b
    and (select status from pa) = 'approved' and (select status from pb) = 'approved'
    and (
      public.chat_everyone(a) or public.chat_everyone(b)
      -- Board talks with leadership and the board.
      or ((select account_type from pa) = 'board' and (select account_type from pb) in ('board', 'mentor', 'supervisor'))
      or ((select account_type from pb) = 'board' and (select account_type from pa) in ('board'))
      -- Mentors and supervisors are staff for their people; staff can reach staff.
      or ((select account_type from pa) in ('mentor', 'supervisor') and (select account_type from pb) in ('mentor', 'supervisor', 'resident', 'kinfolk'))
      or ((select account_type from pb) in ('mentor', 'supervisor') and (select account_type from pa) in ('resident', 'kinfolk'))
      -- Mentor / supervisor / upline relationships.
      or exists (select 1 from public.profiles x where (x.id = a and x.supervisor_id = b) or (x.id = b and x.supervisor_id = a))
      or exists (select 1 from public.mentorships m where m.active and ((m.mentor_id = a and m.mentee_id = b) or (m.mentor_id = b and m.mentee_id = a)))
      or exists (select 1 from public.se_roster r where (r.user_id = a and r.upline_id = b) or (r.user_id = b and r.upline_id = a))
      -- Job seeker and their consultant.
      or exists (select 1 from public.career_profiles c where (c.user_id = a and c.consultant_id = b) or (c.user_id = b and c.consultant_id = a))
      -- Kinfolk and their relationship owner.
      or exists (select 1 from public.kinfolk_profiles k where (k.user_id = a and k.relationship_owner_id = b) or (k.user_id = b and k.relationship_owner_id = a))
      -- People on the same project (client, lead, team).
      or exists (
        select 1 from public.projects pr
        where (a in (pr.client_id, pr.lead_id) or exists (select 1 from public.project_members pm where pm.project_id = pr.id and pm.user_id = a))
          and (b in (pr.client_id, pr.lead_id) or exists (select 1 from public.project_members pm where pm.project_id = pr.id and pm.user_id = b)))
      -- Residents can reach each other (peer projects, Chapter 7 Team-Up).
      or ((select account_type from pa) = 'resident' and (select account_type from pb) = 'resident')
    );
$$;

create or replace function public.chat_contacts()
returns table (id uuid, name text, account_type text, member_id text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.account_type, p.member_id
  from public.profiles p
  where p.status = 'approved' and public.chat_can_contact(auth.uid(), p.id)
  order by coalesce(p.professional_name, p.email);
$$;

-- 2. Conversations & messages ---------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'direct' check (kind in ('direct', 'group')),
  title text,
  direct_key text unique,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid references public.conversations (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conv_members_user_idx on public.conversation_members (user_id);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null default auth.uid(),
  kind text not null default 'text' check (kind in ('text', 'system', 'call')),
  body text not null check (length(body) between 1 and 5000),
  link text check (link is null or link ~* '^(https://|/)'),
  meeting_id uuid,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists messages_conv_idx on public.messages (conversation_id, created_at desc);

create or replace function public.chat_is_member(p_conv uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members m join public.profiles p on p.id = m.user_id
                 where m.conversation_id = p_conv and m.user_id = uid and p.status = 'approved');
$$;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
drop policy if exists conv_read on public.conversations;
create policy conv_read on public.conversations for select to authenticated using (public.chat_is_member(id));
drop policy if exists conv_rename on public.conversations;
create policy conv_rename on public.conversations for update to authenticated using (public.chat_is_member(id) and kind = 'group') with check (public.chat_is_member(id) and kind = 'group');
drop policy if exists convm_read on public.conversation_members;
create policy convm_read on public.conversation_members for select to authenticated using (public.chat_is_member(conversation_id));
drop policy if exists convm_self on public.conversation_members;
create policy convm_self on public.conversation_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists convm_leave on public.conversation_members;
create policy convm_leave on public.conversation_members for delete to authenticated using (user_id = auth.uid());
drop policy if exists msg_read on public.messages;
create policy msg_read on public.messages for select to authenticated using (public.chat_is_member(conversation_id));
drop policy if exists msg_send on public.messages;
create policy msg_send on public.messages for insert to authenticated with check (public.chat_is_member(conversation_id) and sender_id = auth.uid() and kind = 'text');
drop policy if exists msg_edit on public.messages;
create policy msg_edit on public.messages for update to authenticated using (sender_id = auth.uid()) with check (sender_id = auth.uid());

create or replace function public.chat_after_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  update public.conversation_members set last_read_at = new.created_at where conversation_id = new.conversation_id and user_id = new.sender_id;
  return new;
end $$;
drop trigger if exists chat_after_message on public.messages;
create trigger chat_after_message after insert on public.messages for each row execute function public.chat_after_message();

-- Editing: only the body can change; deleting blanks the text.
create or replace function public.chat_edit_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.cvn_is_master() and new.sender_id is distinct from auth.uid() then return new; end if;
  new.conversation_id := old.conversation_id; new.sender_id := old.sender_id; new.kind := old.kind; new.created_at := old.created_at; new.meeting_id := old.meeting_id;
  if new.deleted_at is not null and old.deleted_at is null then new.body := 'Message deleted'; new.link := null;
  elsif new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end $$;
drop trigger if exists chat_edit_guard on public.messages;
create trigger chat_edit_guard before update on public.messages for each row execute function public.chat_edit_guard();

create or replace function public.chat_open_direct(p_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare k text; v uuid;
begin
  if not public.chat_can_contact(auth.uid(), p_user) then raise exception 'You can''t message this member from your account'; end if;
  k := least(auth.uid()::text, p_user::text) || ':' || greatest(auth.uid()::text, p_user::text);
  select id into v from public.conversations where direct_key = k;
  if v is null then
    insert into public.conversations (kind, direct_key, created_by) values ('direct', k, auth.uid()) returning id into v;
    insert into public.conversation_members (conversation_id, user_id, role) values (v, auth.uid(), 'owner'), (v, p_user, 'member');
  end if;
  return v;
end $$;

create or replace function public.chat_create_group(p_title text, p_members uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; m uuid;
begin
  if coalesce(trim(p_title), '') = '' then raise exception 'Give the group a name'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and status = 'approved') then raise exception 'Not allowed'; end if;
  foreach m in array coalesce(p_members, '{}') loop
    if m <> auth.uid() and not public.chat_can_contact(auth.uid(), m) then raise exception 'One of the members can''t be added from your account'; end if;
  end loop;
  insert into public.conversations (kind, title, created_by) values ('group', trim(p_title), auth.uid()) returning id into v;
  insert into public.conversation_members (conversation_id, user_id, role) values (v, auth.uid(), 'owner');
  insert into public.conversation_members (conversation_id, user_id)
    select distinct v, x from unnest(p_members) x where x <> auth.uid() on conflict do nothing;
  return v;
end $$;

create or replace function public.chat_add_members(p_conv uuid, p_members uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare m uuid;
begin
  if not public.chat_is_member(p_conv) then raise exception 'Not allowed'; end if;
  if (select kind from public.conversations where id = p_conv) <> 'group' then raise exception 'People can only be added to group chats'; end if;
  foreach m in array coalesce(p_members, '{}') loop
    if not public.chat_can_contact(auth.uid(), m) then raise exception 'One of the members can''t be added from your account'; end if;
    insert into public.conversation_members (conversation_id, user_id) values (p_conv, m) on conflict do nothing;
  end loop;
  insert into public.messages (conversation_id, sender_id, kind, body)
  values (p_conv, auth.uid(), 'system', (select coalesce(professional_name, email) from public.profiles where id = auth.uid()) || ' added ' ||
    (select string_agg(coalesce(professional_name, email), ', ') from public.profiles where id = any (p_members)));
end $$;

-- Inbox: every conversation with its name, last message and unread count.
create or replace function public.chat_inbox()
returns table (id uuid, kind text, title text, last_message_at timestamptz, last_body text, last_sender text, unread bigint, other_id uuid, other_type text, members bigint)
language sql stable security definer set search_path = public as $$
  select c.id, c.kind,
    case when c.kind = 'group' then c.title else (select coalesce(p.professional_name, p.email) from public.conversation_members o join public.profiles p on p.id = o.user_id where o.conversation_id = c.id and o.user_id <> auth.uid() limit 1) end,
    c.last_message_at,
    (select left(m.body, 120) from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
    (select coalesce(p.professional_name, p.email) from public.messages m join public.profiles p on p.id = m.sender_id where m.conversation_id = c.id order by m.created_at desc limit 1),
    (select count(*) from public.messages m where m.conversation_id = c.id and m.created_at > me.last_read_at and m.sender_id is distinct from auth.uid()),
    case when c.kind = 'direct' then (select o.user_id from public.conversation_members o where o.conversation_id = c.id and o.user_id <> auth.uid() limit 1) end,
    case when c.kind = 'direct' then (select p.account_type from public.conversation_members o join public.profiles p on p.id = o.user_id where o.conversation_id = c.id and o.user_id <> auth.uid() limit 1) end,
    (select count(*) from public.conversation_members o where o.conversation_id = c.id)
  from public.conversations c join public.conversation_members me on me.conversation_id = c.id and me.user_id = auth.uid()
  order by c.last_message_at desc;
$$;

create or replace function public.chat_unread_total()
returns bigint language sql stable security definer set search_path = public as $$
  select count(*) from public.messages m join public.conversation_members me on me.conversation_id = m.conversation_id and me.user_id = auth.uid()
  where m.created_at > me.last_read_at and m.sender_id is distinct from auth.uid();
$$;

create or replace function public.chat_people(p_conv uuid)
returns table (id uuid, name text, account_type text, member_id text, role text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.account_type, p.member_id, m.role
  from public.conversation_members m join public.profiles p on p.id = m.user_id
  where m.conversation_id = p_conv and (public.chat_is_member(p_conv) or public.cvn_is_master())
  order by p.professional_name;
$$;

-- 3. Video meetings (calls and scheduled meetings) ------------------------------------------------
create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations (id) on delete set null,
  title text not null,
  agenda text,
  host_id uuid references public.profiles (id) on delete set null default auth.uid(),
  kind text not null default 'scheduled' check (kind in ('call', 'scheduled')),
  scheduled_for timestamptz,
  duration_minutes int not null default 30,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  started_at timestamptz,
  ended_at timestamptz,
  notes text,
  transcript_url text check (transcript_url is null or transcript_url ~* '^https://'),
  created_at timestamptz not null default now()
);
create table if not exists public.meeting_invites (
  meeting_id uuid references public.meetings (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  response text not null default 'invited' check (response in ('invited', 'yes', 'no', 'maybe')),
  joined_at timestamptz,
  primary key (meeting_id, user_id)
);

create or replace function public.meet_can_join(p_meeting uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved') and exists (
    select 1 from public.meetings mt where mt.id = p_meeting and mt.status <> 'cancelled' and (
      mt.host_id = uid
      or exists (select 1 from public.meeting_invites i where i.meeting_id = mt.id and i.user_id = uid)
      or (mt.conversation_id is not null and public.chat_is_member(mt.conversation_id, uid))
      or public.cvn_is_master(uid)));
$$;

alter table public.meetings enable row level security;
alter table public.meeting_invites enable row level security;
drop policy if exists meetings_read on public.meetings;
create policy meetings_read on public.meetings for select to authenticated using (public.meet_can_join(id));
drop policy if exists meetings_host on public.meetings;
create policy meetings_host on public.meetings for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());
drop policy if exists invites_read on public.meeting_invites;
create policy invites_read on public.meeting_invites for select to authenticated using (public.meet_can_join(meeting_id));
drop policy if exists invites_respond on public.meeting_invites;
create policy invites_respond on public.meeting_invites for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Start a video call in a chat now.
create or replace function public.meet_start_call(p_conv uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; who text; t text;
begin
  if not public.chat_is_member(p_conv) then raise exception 'Not allowed'; end if;
  select id into v from public.meetings where conversation_id = p_conv and status = 'live' and kind = 'call' and started_at > now() - interval '6 hours' order by started_at desc limit 1;
  if v is not null then return v; end if;
  select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
  select coalesce(title, 'Video call') into t from public.conversations where id = p_conv;
  insert into public.meetings (conversation_id, title, host_id, kind, status, started_at, scheduled_for)
  values (p_conv, case when t = 'Video call' then 'Video call with ' || who else t || ' call' end, auth.uid(), 'call', 'live', now(), now()) returning id into v;
  insert into public.messages (conversation_id, sender_id, kind, body, link, meeting_id)
  values (p_conv, auth.uid(), 'call', '📹 ' || who || ' started a video call', '/meet/' || v, v);
  insert into public.notifications (user_id, kind, title, link)
  select m.user_id, 'call', '📹 ' || who || ' is calling you', '/meet/' || v from public.conversation_members m where m.conversation_id = p_conv and m.user_id <> auth.uid();
  return v;
end $$;

-- Schedule a video meeting with invites.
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
  insert into public.meeting_invites (meeting_id, user_id) select v, x from unnest(p_invitees) x where x <> auth.uid() on conflict do nothing;
  select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
  insert into public.notifications (user_id, kind, title, body, link)
  select x, 'meeting', '🗓 ' || who || ' invited you: ' || trim(p_title), to_char(p_when at time zone 'UTC', 'Dy Mon DD, HH24:MI') || ' UTC', '/meetings'
  from unnest(p_invitees) x where x <> auth.uid();
  return v;
end $$;

create or replace function public.meet_set_status(p_meeting uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare mt public.meetings; who text;
begin
  select * into mt from public.meetings where id = p_meeting;
  if mt.id is null or not public.meet_can_join(p_meeting) then raise exception 'Not allowed'; end if;
  if p_status = 'live' then
    if mt.status <> 'live' then
      update public.meetings set status = 'live', started_at = now() where id = p_meeting;
      if mt.kind = 'scheduled' then
        select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
        insert into public.notifications (user_id, kind, title, link)
        select i.user_id, 'meeting', '🔴 ' || mt.title || ' has started', '/meet/' || p_meeting from public.meeting_invites i where i.meeting_id = p_meeting and i.user_id <> auth.uid();
      end if;
    end if;
    update public.meeting_invites set joined_at = coalesce(joined_at, now()) where meeting_id = p_meeting and user_id = auth.uid();
  elsif p_status in ('ended', 'cancelled') then
    if not (mt.host_id = auth.uid() or public.cvn_is_desk() or (mt.kind = 'call' and public.meet_can_join(p_meeting))) then raise exception 'Only the host can end or cancel the meeting'; end if;
    update public.meetings set status = p_status, ended_at = case when p_status = 'ended' then now() else ended_at end where id = p_meeting;
    if mt.conversation_id is not null and p_status = 'ended' then
      insert into public.messages (conversation_id, sender_id, kind, body, meeting_id)
      values (mt.conversation_id, auth.uid(), 'system', '📹 Call ended · ' || greatest(1, round(extract(epoch from (now() - coalesce(mt.started_at, now()))) / 60))::int || ' min', p_meeting);
    end if;
  else
    raise exception 'Unknown status';
  end if;
end $$;

create or replace function public.meet_list()
returns table (id uuid, title text, agenda text, kind text, status text, scheduled_for timestamptz, duration_minutes int, host_id uuid, host text,
  conversation_id uuid, invitees text, my_response text, started_at timestamptz, notes text, transcript_url text)
language sql stable security definer set search_path = public as $$
  select mt.id, mt.title, mt.agenda, mt.kind, mt.status, mt.scheduled_for, mt.duration_minutes, mt.host_id, coalesce(h.professional_name, h.email),
    mt.conversation_id,
    (select string_agg(coalesce(p.professional_name, p.email) || case i.response when 'yes' then ' ✓' when 'no' then ' ✗' when 'maybe' then ' ?' else '' end, ', ')
       from public.meeting_invites i join public.profiles p on p.id = i.user_id where i.meeting_id = mt.id),
    (select response from public.meeting_invites i where i.meeting_id = mt.id and i.user_id = auth.uid()),
    mt.started_at, mt.notes, mt.transcript_url
  from public.meetings mt left join public.profiles h on h.id = mt.host_id
  where public.meet_can_join(mt.id) and (mt.host_id = auth.uid() or exists (select 1 from public.meeting_invites i where i.meeting_id = mt.id and i.user_id = auth.uid())
    or (mt.conversation_id is not null and public.chat_is_member(mt.conversation_id)))
  order by coalesce(mt.scheduled_for, mt.created_at) desc
  limit 200;
$$;

-- 4. Masters keep full access; activity log covers the new tables (no message bodies in the log).
do $$ declare t text; begin
  foreach t in array array['conversations', 'conversation_members', 'messages', 'meetings', 'meeting_invites'] loop
    execute format('drop policy if exists master_all on public.%I', t);
    execute format('create policy master_all on public.%I for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master())', t);
    if t <> 'messages' and exists (select 1 from pg_proc where proname = 'cvn_audit_row') then
      execute format('drop trigger if exists zz_audit on public.%I', t);
      execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.cvn_audit_row()', t);
    end if;
  end loop;
end $$;

do $$ declare f text; begin
  foreach f in array array['chat_everyone(uuid)', 'chat_can_contact(uuid, uuid)', 'chat_contacts()', 'chat_is_member(uuid, uuid)', 'chat_open_direct(uuid)',
    'chat_create_group(text, uuid[])', 'chat_add_members(uuid, uuid[])', 'chat_inbox()', 'chat_unread_total()', 'chat_people(uuid)',
    'meet_can_join(uuid, uuid)', 'meet_start_call(uuid)', 'meet_schedule(text, text, timestamptz, int, uuid[])', 'meet_set_status(uuid, text)', 'meet_list()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant select, insert, update, delete on public.conversations, public.conversation_members, public.messages, public.meetings, public.meeting_invites to authenticated;

-- 5. Supabase Realtime: live chat updates + private video-call signaling channels. -----------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
      execute 'alter publication supabase_realtime add table public.messages';
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'conversation_members') then
      execute 'alter publication supabase_realtime add table public.conversation_members';
    end if;
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'realtime' and table_name = 'messages') then
    execute 'drop policy if exists cvn_meet_read on realtime.messages';
    execute $p$create policy cvn_meet_read on realtime.messages for select to authenticated
      using (realtime.topic() like 'meet:%' and public.meet_can_join(substr(realtime.topic(), 6)::uuid))$p$;
    execute 'drop policy if exists cvn_meet_send on realtime.messages';
    execute $p$create policy cvn_meet_send on realtime.messages for insert to authenticated
      with check (realtime.topic() like 'meet:%' and public.meet_can_join(substr(realtime.topic(), 6)::uuid))$p$;
  end if;
end $$;

-- Optional TURN server for video (Configure → Integrations). STUN works for most home and office networks.
insert into public.cvn_settings (key, value) values ('video', jsonb_build_object('turn_url', '', 'turn_username', '', 'turn_credential', ''))
on conflict (key) do nothing;
