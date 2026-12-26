-- Financial Literacy department + message routing, Study Hall Cafe (library access, live voice rooms, live boards),
-- and the Google workspace (files opened inside the portal).

-- 1. Financial Literacy department ------------------------------------------------------------
insert into public.cvn_departments (name, description, position)
select 'Financial Literacy', 'Quotes, insurance interest, budgets and financial education', 8
where not exists (select 1 from public.cvn_departments where name = 'Financial Literacy');

-- Is this person in a department (member, or its lead)?
create or replace function public.cvn_in_department(p_department text, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select p_department is not null and exists (
    select 1 from public.profiles p where p.id = uid and p.status = 'approved'
      and p.account_type not in ('neighbor', 'job_seeker')
      and (p.department = p_department or exists (select 1 from public.cvn_departments d where d.name = p_department and d.lead_id = uid)));
$$;

-- 2. Website messages: quotes and insurance interest go to Financial Literacy; waiting lists get their own tab.
alter table public.cvn_site_messages drop constraint if exists cvn_site_messages_kind_check;
alter table public.cvn_site_messages add constraint cvn_site_messages_kind_check
  check (kind in ('contact', 'loyalty', 'career', 'job_seeker', 'quote', 'insurance', 'waitlist'));
alter table public.cvn_site_messages add column if not exists department text;
drop policy if exists site_messages_department on public.cvn_site_messages;
create policy site_messages_department on public.cvn_site_messages for select to authenticated using (public.cvn_in_department(department));
drop policy if exists site_messages_department_update on public.cvn_site_messages;
create policy site_messages_department_update on public.cvn_site_messages for update to authenticated
  using (public.cvn_in_department(department)) with check (public.cvn_in_department(department));

create or replace function public.cvn_site_message(
  p_kind text, p_name text, p_email text, p_phone text, p_subject text, p_body text, p_ref text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare e text := nullif(lower(trim(p_email)), ''); ph text := nullif(trim(p_phone), '');
  dept text := case when p_kind in ('quote', 'insurance') then 'Financial Literacy' end;
  head text := case p_kind when 'contact' then '✉️ New website message' when 'loyalty' then '🎟 New loyalty registration'
    when 'career' then '🧰 New career application' when 'quote' then '💬 New quote request'
    when 'insurance' then '🛡 Insurance interest' when 'waitlist' then '📝 New waiting list sign-up' else '🎯 New Job Seeker application' end;
  line text;
begin
  if (select count(*) from public.cvn_site_messages where created_at > now() - interval '1 hour') >= 100
     or (select count(*) from public.cvn_site_messages where created_at > now() - interval '10 minutes'
         and (email = e or phone = ph)) >= 5 then
    return false;
  end if;
  insert into public.cvn_site_messages (kind, name, email, phone, subject, body, ref, department)
  values (p_kind, trim(p_name), e, ph, nullif(trim(p_subject), ''), trim(p_body), nullif(trim(p_ref), ''), dept);
  begin
    line := left(trim(p_name) || coalesce(' · ' || nullif(trim(p_subject), ''), ''), 300);
    perform public.cvn_notify(array['owner', 'admin_assistant'], 'site_message', head, line, '/admin/inbox');
    if dept is not null then
      insert into public.notifications (user_id, kind, title, body, link)
      select p.id, 'site_message', head, line, '/admin/inbox' from public.profiles p
      where p.account_type not in ('owner', 'admin_assistant') and public.cvn_in_department(dept, p.id);
    end if;
  exception when others then null;
  end;
  return true;
end $$;

-- 3. Study Hall Cafe -------------------------------------------------------------------------
-- The team (contractors, partners, staff, leadership) uses the whole cafe. Anyone else is let in one book at a time.
create or replace function public.cafe_team(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved'
    and (account_type not in ('neighbor', 'job_seeker') or is_master));
$$;

create table if not exists public.book_access (
  book_id uuid not null references public.books (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined')),
  note text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  primary key (book_id, user_id)
);
alter table public.book_access enable row level security;
drop policy if exists book_access_read on public.book_access;
create policy book_access_read on public.book_access for select to authenticated using (user_id = auth.uid() or public.book_can_manage(null));

-- Every CVN book on the shelves. The Google Doc link is only sent to people allowed to read that book.
create or replace function public.cafe_books()
returns table (id uuid, title text, brand text, category text, status text, author text, overview text, cover_url text, can_read boolean, doc_url text, my_request text)
language sql stable security definer set search_path = public as $$
  select b.id, b.title, b.brand, coalesce(b.category, 'Needs a category'), b.status, b.author, b.overview, b.cover_url,
    ok.v, case when ok.v then b.doc_url end, a.status
  from public.books b
  left join public.book_access a on a.book_id = b.id and a.user_id = auth.uid()
  cross join lateral (select public.book_can_see(b.id) or coalesce(a.status = 'approved', false) as v) ok
  where (ok.v or (public.cafe_team() and b.client_id is null))
    and (b.doc_url is not null or b.status in ('completed', 'published'))
  order by b.category, b.title;
$$;

create or replace function public.book_request(p_book uuid, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare t text; who text;
begin
  if not public.cafe_team() then raise exception 'Not allowed'; end if;
  select title into t from public.books where id = p_book and client_id is null;
  if t is null then raise exception 'Book not found'; end if;
  insert into public.book_access (book_id, user_id, note) values (p_book, auth.uid(), nullif(left(trim(p_note), 500), ''))
  on conflict (book_id, user_id) do update set status = 'requested', note = excluded.note, created_at = now()
    where public.book_access.status = 'declined';
  if not found then return; end if;
  select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
  perform public.cvn_notify(array['owner', 'admin_assistant'], 'book', '📖 ' || who || ' would like to read a book', t, '/cafe#requests');
end $$;

-- Approve, decline, or invite someone to a book (contractor, partner or client).
create or replace function public.book_access_set(p_book uuid, p_user uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.book_can_manage(null) then raise exception 'Not allowed'; end if;
  if p_status not in ('approved', 'declined') then raise exception 'Unknown status'; end if;
  select title into t from public.books where id = p_book;
  if t is null or not exists (select 1 from public.profiles where id = p_user and status = 'approved') then raise exception 'Not found'; end if;
  insert into public.book_access (book_id, user_id, status, decided_by, decided_at) values (p_book, p_user, p_status, auth.uid(), now())
  on conflict (book_id, user_id) do update set status = p_status, decided_by = auth.uid(), decided_at = now();
  if p_status = 'approved' then
    insert into public.notifications (user_id, kind, title, body, link)
    values (p_user, 'book', '📖 A book is open for you in Study Hall Cafe', t, '/cafe?book=' || p_book);
  end if;
end $$;

-- Rooms: the lounge, topic rooms and one group room per department. Each has live voice and a live board.
create table if not exists public.cafe_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  topic text check (topic is null or length(topic) <= 200),
  kind text not null default 'room' check (kind in ('lounge', 'department', 'team', 'room')),
  department_id uuid unique references public.cvn_departments (id) on delete cascade,
  open_mic boolean not null default true,
  active boolean not null default true,
  position int not null default 100,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  last_live_at timestamptz,
  live_count int not null default 0
);
alter table public.cafe_rooms enable row level security;
create or replace function public.cafe_host(p_room uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.cafe_team(uid) and (public.cvn_is_desk(uid) or exists (
    select 1 from public.cafe_rooms r left join public.cvn_departments d on d.id = r.department_id
    where r.id = p_room and (r.created_by = uid or d.lead_id = uid)));
$$;
create or replace function public.cafe_can_enter(p_room uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.cafe_team(uid) and exists (select 1 from public.cafe_rooms where id = p_room and active);
$$;
drop policy if exists cafe_rooms_read on public.cafe_rooms;
create policy cafe_rooms_read on public.cafe_rooms for select to authenticated using (public.cafe_team());
drop policy if exists cafe_rooms_add on public.cafe_rooms;
create policy cafe_rooms_add on public.cafe_rooms for insert to authenticated
  with check (public.cafe_team() and created_by = auth.uid() and department_id is null and kind in ('team', 'room'));
drop policy if exists cafe_rooms_edit on public.cafe_rooms;
create policy cafe_rooms_edit on public.cafe_rooms for update to authenticated using (public.cafe_host(id)) with check (public.cafe_host(id));

create or replace function public.cafe_ping(p_room uuid, p_count int)
returns void language sql security definer set search_path = public as $$
  update public.cafe_rooms set last_live_at = now(), live_count = greatest(0, least(p_count, 500))
  where id = p_room and public.cafe_can_enter(p_room);
$$;

insert into public.cafe_rooms (name, topic, kind, position, created_by)
select * from (values
  ('The Main Floor', 'Drop in, say hello and talk about what you are working on.', 'lounge', 1, null::uuid),
  ('Book Club', 'Read a CVN book together and talk it through.', 'lounge', 2, null::uuid)) v
where not exists (select 1 from public.cafe_rooms where kind = 'lounge');
insert into public.cafe_rooms (name, topic, kind, department_id, position, created_by)
select d.name, d.description, 'department', d.id, 10 + d.position, null from public.cvn_departments d
on conflict (department_id) do nothing;
-- A new department gets its room; a renamed or closed one updates its room.
create or replace function public.cafe_department_room()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.cafe_rooms (name, topic, kind, department_id, position, active, created_by)
  values (left(new.name, 80), left(new.description, 200), 'department', new.id, 10 + new.position, new.active, null)
  on conflict (department_id) do update set name = excluded.name, topic = excluded.topic, active = excluded.active, position = excluded.position;
  return new;
end $$;
drop trigger if exists cafe_department_room on public.cvn_departments;
create trigger cafe_department_room after insert or update on public.cvn_departments for each row execute function public.cafe_department_room();

-- The dry erase board: pen strokes and sticky notes, saved as people draw.
create table if not exists public.cafe_board (
  id uuid primary key,
  room_id uuid not null references public.cafe_rooms (id) on delete cascade,
  kind text not null check (kind in ('stroke', 'note')),
  data jsonb not null check (pg_column_size(data) < 60000),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists cafe_board_room on public.cafe_board (room_id, created_at);
alter table public.cafe_board enable row level security;
drop policy if exists cafe_board_all on public.cafe_board;
create policy cafe_board_all on public.cafe_board for all to authenticated
  using (public.cafe_can_enter(room_id)) with check (public.cafe_can_enter(room_id));

-- Private live channel for each room (voice signaling and board updates).
drop policy if exists cvn_cafe_read on realtime.messages;
create policy cvn_cafe_read on realtime.messages for select to authenticated
  using (case when realtime.topic() ~ '^cafe:[0-9a-f-]{36}$' then public.cafe_can_enter(substr(realtime.topic(), 6)::uuid) else false end);
drop policy if exists cvn_cafe_send on realtime.messages;
create policy cvn_cafe_send on realtime.messages for insert to authenticated
  with check (case when realtime.topic() ~ '^cafe:[0-9a-f-]{36}$' then public.cafe_can_enter(substr(realtime.topic(), 6)::uuid) else false end);

-- 4. Google workspace: Docs, Sheets, Forms, Slides and Drive folders opened inside the portal. ----------------------
create table if not exists public.cvn_files (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 200),
  kind text not null check (kind in ('doc', 'sheet', 'form', 'slides', 'folder')),
  url text not null unique check (url ~* '^https://(docs|drive)\.google\.com/'),
  department text,
  leaders_only boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.cvn_files enable row level security;
drop policy if exists cvn_files_read on public.cvn_files;
create policy cvn_files_read on public.cvn_files for select to authenticated using (public.cafe_team() and (not leaders_only or public.cvn_is_desk()));
drop policy if exists cvn_files_add on public.cvn_files;
create policy cvn_files_add on public.cvn_files for insert to authenticated
  with check (public.cafe_team() and created_by = auth.uid() and (not leaders_only or public.cvn_is_desk()));
drop policy if exists cvn_files_edit on public.cvn_files;
create policy cvn_files_edit on public.cvn_files for update to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());
drop policy if exists cvn_files_remove on public.cvn_files;
create policy cvn_files_remove on public.cvn_files for delete to authenticated using (public.cvn_is_desk() or created_by = auth.uid());

-- 5. Permissions ----------------------------------------------------------------------------
revoke all on public.book_access, public.cafe_rooms, public.cafe_board, public.cvn_files from anon, authenticated;
grant select on public.book_access to authenticated;
grant select, insert on public.cafe_rooms to authenticated;
grant update (name, topic, open_mic, active) on public.cafe_rooms to authenticated;
grant select, insert, update, delete on public.cafe_board, public.cvn_files to authenticated;
do $$ declare f text; begin
  foreach f in array array['cvn_in_department(text, uuid)', 'cafe_team(uuid)', 'cafe_books()', 'book_request(uuid, text)', 'book_access_set(uuid, uuid, text)',
    'cafe_host(uuid, uuid)', 'cafe_can_enter(uuid, uuid)', 'cafe_ping(uuid, int)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function public.cafe_department_room() from public, anon, authenticated;
