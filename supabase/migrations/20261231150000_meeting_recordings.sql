-- Every meeting is recorded for training. People press a button on screen to approve; only those who approved are seen and heard in the file.
-- Recordings go privately to the Owner and Admin, who review them and release them to the Study Hall Café, approve them as content, or delete them.

create table if not exists public.meeting_consent (
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  approved boolean not null,
  answered_at timestamptz not null default now(),
  primary key (meeting_id, user_id)
);
create table if not exists public.meeting_recordings (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references public.meetings (id) on delete set null,
  title text not null,
  notes text,
  status text not null default 'review' check (status in ('review', 'cafe', 'content', 'kept')),
  recorder uuid references public.profiles (id) on delete set null,
  mime text not null default 'video/webm' check (mime in ('video/webm', 'video/mp4')),
  parts int not null default 0,
  bytes bigint not null default 0,
  started_at timestamptz not null default now(),
  last_part_at timestamptz not null default now(),
  ended_at timestamptz,
  released_at timestamptz,
  released_by uuid references public.profiles (id) on delete set null
);
create index if not exists meeting_recordings_status on public.meeting_recordings (status, started_at desc);

create or replace function public.rec_admin() returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_master() or public.is_owner_or_admin() $$;

alter table public.meeting_consent enable row level security;
alter table public.meeting_recordings enable row level security;
drop policy if exists consent_read on public.meeting_consent;
create policy consent_read on public.meeting_consent for select to authenticated using (user_id = auth.uid() or public.rec_admin());
drop policy if exists recordings_read on public.meeting_recordings;
create policy recordings_read on public.meeting_recordings for select to authenticated using (public.rec_admin() or (status = 'cafe' and public.cafe_team()));
drop policy if exists recordings_delete on public.meeting_recordings;
create policy recordings_delete on public.meeting_recordings for delete to authenticated using (public.rec_admin());
revoke all on public.meeting_consent, public.meeting_recordings from anon, authenticated;
grant select on public.meeting_consent to authenticated;
grant select, delete on public.meeting_recordings to authenticated;

create or replace function public.rec_consent(p_meeting uuid, p_yes boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.meet_can_join(p_meeting) then raise exception 'Not allowed'; end if;
  insert into public.meeting_consent (meeting_id, user_id, approved) values (p_meeting, auth.uid(), p_yes)
  on conflict (meeting_id, user_id) do update set approved = excluded.approved, answered_at = now();
end $$;

-- Close a recording and tell the Owner and Admin. One with nothing in it disappears.
create or replace function public.rec_close(p_rec uuid) returns void language plpgsql security definer set search_path = public as $$
declare r public.meeting_recordings;
begin
  delete from public.meeting_recordings where id = p_rec and ended_at is null and parts = 0;
  update public.meeting_recordings set ended_at = last_part_at where id = p_rec and ended_at is null returning * into r;
  if r.id is not null then
    perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'meeting', '🎬 New recording to review', r.title, '/meetings/recordings');
  end if;
end $$;

create or replace function public.rec_tidy() returns void language plpgsql security definer set search_path = public as $$
declare x uuid;
begin
  for x in select id from public.meeting_recordings where ended_at is null and last_part_at < now() - interval '3 minutes' loop perform public.rec_close(x); end loop;
end $$;

create or replace function public.rec_start(p_meeting uuid, p_mime text) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; t text;
begin
  if not public.meet_can_join(p_meeting) then raise exception 'Not allowed'; end if;
  if not exists (select 1 from public.meeting_consent where meeting_id = p_meeting and user_id = auth.uid() and approved) then raise exception 'Approve the recording first'; end if;
  select title into t from public.meetings where id = p_meeting and status = 'live';
  if t is null then raise exception 'This meeting is not live'; end if;
  perform public.rec_tidy();
  insert into public.meeting_recordings (meeting_id, title, recorder, mime)
  values (p_meeting, t, auth.uid(), case when p_mime like 'video/mp4%' then 'video/mp4' else 'video/webm' end) returning id into v;
  return v;
end $$;

create or replace function public.rec_part(p_rec uuid, p_no int, p_bytes bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.meeting_recordings set parts = greatest(parts, p_no + 1), bytes = bytes + greatest(0, least(p_bytes, 52428800)), last_part_at = now()
  where id = p_rec and recorder = auth.uid() and ended_at is null and p_no between 0 and 5000;
  if not found then raise exception 'This recording is closed'; end if;
end $$;

create or replace function public.rec_finish(p_rec uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.meeting_recordings where id = p_rec and recorder = auth.uid()) then perform public.rec_close(p_rec); end if;
end $$;

-- For the review page: everything, with who approved and who did not.
create or replace function public.rec_list() returns table (id uuid, meeting_id uuid, title text, notes text, status text, mime text, parts int, bytes bigint, started_at timestamptz, ended_at timestamptz, approved text, declined text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.rec_admin() then return; end if;
  perform public.rec_tidy();
  return query select r.id, r.meeting_id, r.title, r.notes, r.status, r.mime, r.parts, r.bytes, r.started_at, r.ended_at,
    (select string_agg(coalesce(p.professional_name, 'Member'), ', ' order by p.professional_name) from public.meeting_consent c join public.profiles p on p.id = c.user_id where c.meeting_id = r.meeting_id and c.approved),
    (select string_agg(coalesce(p.professional_name, 'Member'), ', ' order by p.professional_name) from public.meeting_consent c join public.profiles p on p.id = c.user_id where c.meeting_id = r.meeting_id and not c.approved)
  from public.meeting_recordings r order by r.started_at desc limit 300;
end $$;

create or replace function public.rec_release(p_rec uuid, p_status text, p_title text, p_notes text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.rec_admin() then raise exception 'Only the Owner and Admin can release recordings'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Give the video a name'; end if;
  update public.meeting_recordings set status = p_status, title = left(trim(p_title), 200), notes = nullif(left(trim(p_notes), 2000), ''),
    released_at = case when p_status in ('cafe', 'content') then now() end, released_by = case when p_status in ('cafe', 'content') then auth.uid() end
  where id = p_rec and ended_at is not null;
  if not found then raise exception 'That recording is still going or was deleted'; end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['rec_admin()', 'rec_consent(uuid, boolean)', 'rec_start(uuid, text)', 'rec_part(uuid, int, bigint)', 'rec_finish(uuid)', 'rec_list()', 'rec_release(uuid, text, text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function public.rec_close(uuid), public.rec_tidy() from public, anon, authenticated;

-- Private files, saved a few seconds at a time as <recording id>/<00000>.webm so a dropped call never loses the meeting.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvn-recordings', 'cvn-recordings', false, 52428800, array['video/webm', 'video/mp4']) on conflict (id) do nothing;

create or replace function public.rec_file(p_name text, p_write boolean) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.meeting_recordings r where r.id::text = split_part(p_name, '/', 1) and case when p_write
    then r.recorder = auth.uid() and r.ended_at is null and p_name ~ '^[0-9a-f-]{36}/[0-9]{5}\.(webm|mp4)$'
    else public.rec_admin() or (r.status = 'cafe' and public.cafe_team()) end) $$;
revoke execute on function public.rec_file(text, boolean) from public, anon;
grant execute on function public.rec_file(text, boolean) to authenticated;
drop policy if exists cvn_recordings_add on storage.objects;
create policy cvn_recordings_add on storage.objects for insert to authenticated with check (bucket_id = 'cvn-recordings' and public.rec_file(name, true));
drop policy if exists cvn_recordings_read on storage.objects;
create policy cvn_recordings_read on storage.objects for select to authenticated using (bucket_id = 'cvn-recordings' and public.rec_file(name, false));
drop policy if exists cvn_recordings_remove on storage.objects;
create policy cvn_recordings_remove on storage.objects for delete to authenticated using (bucket_id = 'cvn-recordings' and public.rec_admin());
