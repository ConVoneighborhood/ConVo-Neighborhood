-- Handed over: pass any project to the right hands. A handover always has one named person responsible (holder_id is
-- never empty), even when the work itself goes to an AI. All changes go through the ho_* functions below.
create table if not exists public.handovers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  stage text not null default 'semi' check (stage in ('packaged', 'semi', 'started')),
  project_id uuid references public.projects (id) on delete set null,
  book_id uuid references public.books (id) on delete set null,
  business_id uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  from_id uuid references public.profiles (id) on delete set null,
  holder_id uuid not null references public.profiles (id),
  to_ai boolean not null default false,
  moves_lead boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'active', 'review', 'final', 'done')),
  progress int not null default 0 check (progress between 0 and 100),
  stands text check (length(stands) <= 240),
  next_move text not null check (length(trim(next_move)) between 1 and 240),
  due_date date,
  back_on date,
  color_a text not null default '#ec6d36' check (color_a ~ '^#[0-9a-f]{6}$'),
  color_b text not null default '#f3c548' check (color_b ~ '^#[0-9a-f]{6}$'),
  cc_emails text[] not null default '{}',
  passed_at timestamptz not null default now(),
  moved_at timestamptz not null default now(),
  nudged_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.handover_people (
  handover_id uuid not null references public.handovers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'reviewer' check (role in ('reviewer', 'cc', 'helper')),
  decision text not null default 'none' check (decision in ('none', 'more_time', 'changes', 'approved')),
  review_by date,
  nudged_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (handover_id, user_id)
);
create table if not exists public.handover_posts (
  id uuid primary key default gen_random_uuid(),
  handover_id uuid not null references public.handovers (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('note', 'voice', 'mockup', 'decision', 'progress', 'consult', 'pass', 'final')),
  body text check (length(body) <= 600),
  url text check (url ~ '^(https://|/meet/)' and length(url) <= 1000),
  file_path text,
  file_type text,
  to_id uuid references public.profiles (id) on delete set null, -- who it was handed over to
  on_screen boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists handovers_holder on public.handovers (holder_id, status);
-- One open handover per project or book, so there is only ever one answer to "who has it?".
create unique index if not exists handovers_one_project on public.handovers (project_id) where status <> 'done';
create unique index if not exists handovers_one_book on public.handovers (book_id) where status <> 'done';
create index if not exists handover_people_user on public.handover_people (user_id);
create index if not exists handover_posts_ho on public.handover_posts (handover_id, created_at);
-- Freelancers hired outside the firm (Fiverr) for a project. Residents and the CVN team only. No passwords are kept here.
create table if not exists public.handover_freelancers (
  id uuid primary key default gen_random_uuid(),
  handover_id uuid not null references public.handovers (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  freelancer text not null check (length(trim(freelancer)) between 1 and 80),
  job text check (length(job) <= 200),
  url text check (url ~ '^https://([a-z0-9-]+\.)*fiverr\.com(/|$)' and length(url) <= 1000),
  status text not null default 'talking' check (status in ('talking', 'ordered', 'delivered', 'finished')),
  created_at timestamptz not null default now()
);
alter table public.handover_freelancers enable row level security;
alter table public.handovers enable row level security;
alter table public.handover_people enable row level security;
alter table public.handover_posts enable row level security;

create or replace function public.ho_can_see(p_id uuid, uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved') and (public.cvn_is_desk(uid)
    or exists (select 1 from public.handovers h where h.id = p_id and uid in (h.created_by, h.from_id, h.holder_id))
    or exists (select 1 from public.handover_people p where p.handover_id = p_id and p.user_id = uid));
$$;
create or replace function public.ho_can_manage(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved') and (public.cvn_is_desk()
    or exists (select 1 from public.handovers h where h.id = p_id and (h.holder_id = auth.uid() or (h.status = 'waiting' and h.from_id = auth.uid()))));
$$;
drop policy if exists ho_read on public.handovers;
create policy ho_read on public.handovers for select to authenticated using (public.ho_can_see(id));
drop policy if exists ho_people_read on public.handover_people;
create policy ho_people_read on public.handover_people for select to authenticated using (public.ho_can_see(handover_id));
drop policy if exists ho_posts_read on public.handover_posts;
create policy ho_posts_read on public.handover_posts for select to authenticated using (public.ho_can_see(handover_id) and (kind <> 'final' or public.cvn_is_team()));
drop policy if exists ho_freelancers_read on public.handover_freelancers;
create policy ho_freelancers_read on public.handover_freelancers for select to authenticated using (public.cvn_is_team() and public.ho_can_see(handover_id));
drop policy if exists master_all on public.handover_freelancers;
create policy master_all on public.handover_freelancers for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());
drop policy if exists master_all on public.handovers;
create policy master_all on public.handovers for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());
drop policy if exists master_all on public.handover_people;
create policy master_all on public.handover_people for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());
drop policy if exists master_all on public.handover_posts;
create policy master_all on public.handover_posts for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master());
revoke all on public.handovers, public.handover_people, public.handover_posts, public.handover_freelancers from anon;

-- Helpers (not callable from the browser) -------------------------------------------------------
create or replace function public.ho_name(p uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(professional_name, split_part(email, '@', 1), 'A member') from public.profiles where id = p $$;

create or replace function public.ho_role(p uuid) returns text language sql stable security definer set search_path = public as $$
  select case when chair is not null then 'Admin Executive' else case account_type when 'owner' then 'Owner' when 'admin_assistant' then 'Admin Executive' when 'job_seeker' then 'Neighbor' when 'c_suite' then 'C-Suite' when 'mentor' then 'Supervisor'
    else initcap(replace(account_type, '_', ' ')) end end from public.profiles where id = p $$;

-- Who can be handed work or asked to review: people you can already message, everyone on the same handover,
-- and Kinfolk for Residents and the team. Neighbors stay private unless you share a project with them.
create or replace function public.ho_can_reach(p_to uuid, p_ho uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p_to <> auth.uid() and exists (select 1 from public.profiles where id = p_to and status = 'approved') and (public.chat_can_contact(auth.uid(), p_to)
    or (public.cvn_is_team() and exists (select 1 from public.profiles where id = p_to and account_type = 'kinfolk'))
    or (p_ho is not null and public.ho_can_see(p_ho) and (exists (select 1 from public.handovers h where h.id = p_ho and p_to in (h.created_by, h.from_id, h.holder_id))
      or exists (select 1 from public.handover_people x where x.handover_id = p_ho and x.user_id = p_to)))) $$;
create or replace function public.ho_contacts(p_ho uuid default null) returns table (id uuid, name text, account_type text, role text) language sql stable security definer set search_path = public as $$
  select p.id, public.ho_name(p.id), p.account_type, public.ho_role(p.id) from public.profiles p where public.ho_can_reach(p.id, p_ho) order by 2 $$;

-- The Owner or the Admin Executive: who keeps watch when nobody else does.
create or replace function public.ho_keeper(p_not uuid) returns uuid language sql stable security definer set search_path = public as $$
  select id from public.profiles where status = 'approved' and (account_type = 'owner' or chair is not null) and id is distinct from p_not
  order by (account_type = 'owner') desc, created_at limit 1 $$;

create or replace function public.ho_tell(p_id uuid, p_title text, p_body text) returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, link)
  select distinct x.u, 'handover', p_title, left(p_body, 200), '/handover/' || p_id from (
    select unnest(array[h.created_by, h.from_id, h.holder_id]) u from public.handovers h where h.id = p_id
    union select user_id from public.handover_people where handover_id = p_id) x
  where x.u is not null and x.u is distinct from auth.uid() $$;

-- The same, for the Residents and team on it plus the Owner and Admin Executive. Neighbors and Kinfolk are not told.
create or replace function public.ho_tell_team(p_id uuid, p_title text, p_body text) returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, link)
  select p.id, 'handover', p_title, left(p_body, 200), '/handover/' || p_id from public.profiles p
  where p.status = 'approved' and p.id is distinct from auth.uid() and (p.account_type = 'owner' or p.chair is not null or (public.cvn_is_team(p.id) and (
    exists (select 1 from public.handovers h where h.id = p_id and p.id in (h.created_by, h.from_id, h.holder_id))
    or exists (select 1 from public.handover_people x where x.handover_id = p_id and x.user_id = p.id)))) $$;

create or replace function public.ho_target(p_to text, p_person uuid, p_ho uuid) returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  if p_to = 'ai' then v := public.ho_keeper(auth.uid());
  elsif p_to in ('owner', 'admin') then
    select id into v from public.profiles where status = 'approved' and id <> auth.uid()
      and case p_to when 'owner' then account_type = 'owner' else chair is not null end order by created_at limit 1;
  elsif p_to = 'person' and p_person is not null and public.ho_can_reach(p_person, p_ho) then v := p_person;
  end if;
  if v is null then raise exception 'Choose who is taking this over. It cannot be you.'; end if;
  return v;
end $$;

-- Hand something over ---------------------------------------------------------------------------
create or replace function public.ho_create(p jsonb, p_reviewers uuid[] default '{}', p_cc text[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; me uuid := auth.uid(); hold uuid; prj uuid := nullif(p ->> 'project_id', '')::uuid; bk uuid := nullif(p ->> 'book_id', '')::uuid;
  biz uuid := nullif(p ->> 'business_id', '')::uuid; r uuid; e text; m uuid; outside text[] := '{}';
begin
  if not exists (select 1 from public.profiles where id = me and status = 'approved') then raise exception 'Your account needs to be approved first.'; end if;
  if (select count(*) from public.handovers where created_by = me and created_at > now() - interval '1 hour') >= 30 then raise exception 'That is a lot of handovers in one hour. Please wait a little.'; end if;
  if coalesce(trim(p ->> 'title'), '') = '' then raise exception 'What are you handing over? Give it a name.'; end if;
  if coalesce(trim(p ->> 'next_move'), '') = '' then raise exception 'Say the one next move, so they can start.'; end if;
  if cardinality(p_reviewers) > 30 or cardinality(p_cc) > 20 then raise exception 'That is too many people at once.'; end if;
  if prj is not null and not public.prj_can_manage(prj) then raise exception 'Only the person who has this project can hand it over.'; end if;
  if bk is not null and not public.book_can_work(bk) then raise exception 'Only the person who has this book can hand it over.'; end if;
  if biz is not null and biz <> me and not public.bp_can_manage(biz) then raise exception 'You cannot hand over that business.'; end if;
  if exists (select 1 from public.handovers where status <> 'done' and (project_id = prj or book_id = bk)) then raise exception 'This is already being handed over. Open it from the Handover page.'; end if;
  hold := public.ho_target(p ->> 'to', nullif(p ->> 'person', '')::uuid, null);
  insert into public.handovers (title, stage, project_id, book_id, business_id, created_by, from_id, holder_id, to_ai, moves_lead, progress, stands, next_move, due_date, back_on, color_a, color_b)
  values (trim(p ->> 'title'), coalesce(p ->> 'stage', 'semi'), prj, bk, biz, me, me, hold, p ->> 'to' = 'ai', prj is not null and public.prj_can_manage(prj),
    coalesce((p ->> 'progress')::int, 0), nullif(trim(p ->> 'stands'), ''), trim(p ->> 'next_move'), nullif(p ->> 'due_date', '')::date, nullif(p ->> 'back_on', '')::date,
    lower(coalesce(p ->> 'color_a', '#ec6d36')), lower(coalesce(p ->> 'color_b', '#f3c548'))) returning id into v;
  foreach r in array coalesce(p_reviewers, '{}') loop
    if r <> hold and public.ho_can_reach(r, null) then
      insert into public.handover_people (handover_id, user_id) values (v, r) on conflict do nothing; end if;
  end loop;
  foreach e in array coalesce(p_cc, '{}') loop
    e := lower(trim(e)); m := null;
    if e = '' then continue; end if;
    if e !~ '^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$' or length(e) > 254 then raise exception 'This email does not look right: %', left(e, 80); end if;
    select id into m from public.profiles where lower(email) = e and (id = me or public.ho_can_reach(id, null)) limit 1;
    if m is null then outside := outside || e;
    elsif m not in (me, hold) then insert into public.handover_people (handover_id, user_id, role) values (v, m, 'cc') on conflict do nothing; end if;
  end loop;
  update public.handovers set cc_emails = outside where id = v;
  insert into public.handover_posts (handover_id, author_id, to_id, kind, body)
  values (v, me, hold, 'pass', 'Handed over to ' || public.ho_name(hold) || ', ' || public.ho_role(hold) || case when p ->> 'to' = 'ai' then ', working with AI' else '' end || '.');
  perform public.ho_tell(v, '🔁 ' || public.ho_name(me) || ' handed over to ' || public.ho_name(hold) || ': ' || trim(p ->> 'title'), 'Next move: ' || trim(p ->> 'next_move'));
  return v;
end $$;

-- "Got it": the new person is now responsible. The desk can step in and take anything.
create or replace function public.ho_accept(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare h public.handovers;
begin
  select * into h from public.handovers where id = p_id for update;
  if h.id is null or not (h.holder_id = auth.uid() or public.cvn_is_desk()) then raise exception 'Only the person it was handed to can take this.'; end if;
  if h.status = 'done' then raise exception 'This one is finished.'; end if;
  if h.holder_id <> auth.uid() then insert into public.handover_people (handover_id, user_id, role) values (p_id, h.holder_id, 'cc') on conflict do nothing; end if;
  update public.handovers set holder_id = auth.uid(), status = case when status <> 'waiting' then status when public.cvn_is_team() then 'active' else 'review' end, moved_at = now(), nudged_at = null where id = p_id;
  if h.moves_lead and public.cvn_is_team() then
    update public.projects set lead_id = auth.uid(), updated_at = now() where id = h.project_id; end if;
  insert into public.handover_posts (handover_id, author_id, to_id, kind, body) values (p_id, auth.uid(), case when h.holder_id <> auth.uid() then auth.uid() end, 'pass', 'Got it. I am responsible for this now.');
  perform public.ho_tell(p_id, '✅ ' || public.ho_name(auth.uid()) || ' has it: ' || h.title, h.next_move);
end $$;

-- Pass it on again. The holder, the desk, or the sender while nobody has taken it yet.
create or replace function public.ho_pass(p_id uuid, p_to text, p_person uuid, p_next text) returns void language plpgsql security definer set search_path = public as $$
declare h public.handovers; hold uuid;
begin
  if not public.ho_can_manage(p_id) then raise exception 'Only the person responsible can pass this on.'; end if;
  if coalesce(trim(p_next), '') = '' then raise exception 'Say the one next move, so they can start.'; end if;
  hold := public.ho_target(p_to, p_person, p_id);
  select * into h from public.handovers where id = p_id for update;
  if h.status = 'done' then raise exception 'This one is finished.'; end if;
  if hold = h.holder_id and h.status <> 'waiting' then raise exception '% already has it.', public.ho_name(hold); end if;
  -- Whoever had it keeps access, so nothing they were part of disappears.
  insert into public.handover_people (handover_id, user_id, role) select p_id, u, 'cc' from unnest(array[h.from_id, h.holder_id]) u where u is not null and u <> hold on conflict do nothing;
  update public.handovers set from_id = auth.uid(), holder_id = hold, to_ai = p_to = 'ai', status = 'waiting', next_move = trim(p_next), passed_at = now(), moved_at = now(), nudged_at = null where id = p_id;
  insert into public.handover_posts (handover_id, author_id, to_id, kind, body)
  values (p_id, auth.uid(), hold, 'pass', 'Handed over to ' || public.ho_name(hold) || ', ' || public.ho_role(hold) || case when p_to = 'ai' then ', working with AI' else '' end || '. Next move: ' || trim(p_next));
  perform public.ho_tell(p_id, '🔁 ' || public.ho_name(auth.uid()) || ' handed over to ' || public.ho_name(hold) || ': ' || h.title, 'Next move: ' || trim(p_next));
end $$;

create or replace function public.ho_progress(p_id uuid, p_progress int, p_next text, p_status text, p_a text, p_b text) returns void language plpgsql security definer set search_path = public as $$
declare h public.handovers; n int := least(greatest(coalesce(p_progress, 0), 0), 100);
begin
  select * into h from public.handovers where id = p_id for update;
  if h.id is null or not (public.cvn_is_desk() or (h.holder_id = auth.uid() and public.cvn_is_team())) then raise exception 'Only the Resident who has this can move it.'; end if;
  if h.status = 'waiting' then raise exception 'Take it first with “Got it”.'; end if;
  if h.status = 'done' then raise exception 'This one is finished.'; end if;
  if p_status not in ('active', 'review', 'final') then raise exception 'Choose a status.'; end if;
  update public.handovers set progress = n, status = p_status, next_move = coalesce(nullif(trim(p_next), ''), next_move),
    color_a = coalesce(lower(p_a), color_a), color_b = coalesce(lower(p_b), color_b), moved_at = now(), nudged_at = null where id = p_id;
  if p_status = 'final' then
    insert into public.handover_posts (handover_id, author_id, kind, body) values (p_id, auth.uid(), 'final', n || '% · Sent to the Owner and Admin Executive for final approval.');
    perform public.ho_tell_team(p_id, '🏁 Final approval needed: ' || h.title, public.ho_name(auth.uid()) || ' says it is ready.');
    return;
  end if;
  insert into public.handover_posts (handover_id, author_id, kind, body)
  values (p_id, auth.uid(), 'progress', n || '% · ' || case p_status when 'review' then 'Ready for review. ' || coalesce(trim(p_next), '') else 'Next move: ' || coalesce(nullif(trim(p_next), ''), h.next_move) end);
  perform public.ho_tell(p_id, case p_status when 'review' then '👀 Ready for your review: ' else '📈 ' || n || '%: ' end || h.title, coalesce(p_next, h.next_move));
end $$;

-- Final approval: the Owner or Admin Executive only. It either finishes the project or goes back with one change.
create or replace function public.ho_final(p_id uuid, p_ok boolean, p_note text) returns void language plpgsql security definer set search_path = public as $$
declare h public.handovers;
begin
  if not public.cvn_is_master() then raise exception 'Only the Owner or the Admin Executive can give final approval.'; end if;
  select * into h from public.handovers where id = p_id for update;
  if h.id is null or h.status in ('waiting', 'done') or (h.status <> 'final' and h.progress < 80) then raise exception 'This is not ready for final approval yet.'; end if;
  if p_ok then
    update public.handovers set status = 'done', progress = 100, moved_at = now(), nudged_at = null where id = p_id;
    insert into public.handover_posts (handover_id, author_id, kind, body) values (p_id, auth.uid(), 'progress', 'Finished. Final approval by ' || public.ho_name(auth.uid()) || ', ' || public.ho_role(auth.uid()) || '.');
    perform public.ho_tell(p_id, '🏁 Finished: ' || h.title, 'Approved by ' || public.ho_name(auth.uid()) || '.');
  else
    if coalesce(trim(p_note), '') = '' then raise exception 'Say what to change.'; end if;
    update public.handovers set status = 'active', next_move = left(trim(p_note), 240), moved_at = now(), nudged_at = null where id = p_id;
    insert into public.handover_posts (handover_id, author_id, kind, body) values (p_id, auth.uid(), 'final', 'Not yet. ' || left(trim(p_note), 500));
    perform public.ho_tell_team(p_id, '✏️ One more change: ' || h.title, left(trim(p_note), 200));
  end if;
end $$;

-- Fiverr: which freelancer is working on this, for the Residents on it.
create or replace function public.ho_freelancer(p_id uuid, p_row uuid, p_name text, p_job text, p_url text, p_status text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.cvn_is_team() and public.ho_can_see(p_id)) then raise exception 'This is for the Residents on this project.'; end if;
  if p_row is not null then
    update public.handover_freelancers set status = p_status where id = p_row and handover_id = p_id;
  else
    insert into public.handover_freelancers (handover_id, added_by, freelancer, job, url) values (p_id, auth.uid(), trim(p_name), nullif(trim(p_job), ''), nullif(trim(p_url), ''));
    perform public.ho_tell_team(p_id, '🎨 Fiverr: ' || trim(p_name), 'Now working with ' || public.ho_name(auth.uid()) || '.');
  end if;
  update public.handovers set moved_at = now(), nudged_at = null where id = p_id;
end $$;

-- Notes, voice, mockups, examples. File must already be uploaded by the same person into this handover's folder.
create or replace function public.ho_post(p_id uuid, p_kind text, p_body text, p_url text, p_file text, p_type text, p_screen boolean) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; t text;
begin
  if not public.ho_can_see(p_id) then raise exception 'You are not on this handover.'; end if;
  if p_kind not in ('note', 'voice', 'mockup') then raise exception 'That cannot be posted here.'; end if;
  if coalesce(trim(p_body), '') = '' and p_url is null and p_file is null then raise exception 'Add a few words, a file or a link.'; end if;
  if p_url is not null and p_url !~ '^https://' then raise exception 'Links must start with https://'; end if;
  if p_file is not null and (p_file not like 'hand/' || p_id || '/%' or not exists (
    select 1 from storage.objects o where o.bucket_id = 'cvn-files' and o.name = p_file and o.owner_id = auth.uid()::text)) then raise exception 'That file did not upload. Try again.'; end if;
  insert into public.handover_posts (handover_id, author_id, kind, body, url, file_path, file_type, on_screen)
  values (p_id, auth.uid(), p_kind, nullif(trim(p_body), ''), p_url, p_file, left(p_type, 80), coalesce(p_screen, false) and (p_url is not null or p_file is not null)) returning id into v;
  update public.handovers set moved_at = now(), nudged_at = null where id = p_id returning title into t;
  perform public.ho_tell(p_id, case p_kind when 'voice' then '🎙 ' when 'mockup' then '🖼 ' else '💬 ' end || public.ho_name(auth.uid()) || ' · ' || t,
    coalesce(nullif(trim(p_body), ''), case p_kind when 'voice' then 'Left a voice note.' else 'Shared something for the screens.' end));
  return v;
end $$;

create or replace function public.ho_screen(p_post uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare x public.handover_posts;
begin
  select * into x from public.handover_posts where id = p_post;
  if x.id is null or not (x.author_id = auth.uid() or public.ho_can_manage(x.handover_id)) or not public.ho_can_see(x.handover_id) then raise exception 'You cannot change that screen.'; end if;
  update public.handover_posts set on_screen = p_on and (url is not null or file_path is not null) where id = p_post;
end $$;

-- A reviewer's answer: approve, ask for a change, or take more time (with a date, so it never goes quiet).
create or replace function public.ho_review(p_id uuid, p_decision text, p_by date, p_note text) returns void language plpgsql security definer set search_path = public as $$
declare t text; w text := case p_decision when 'approved' then 'Approved' when 'changes' then 'Asked for a change' else 'Needs more time, until ' || to_char(p_by, 'Mon FMDD') end;
begin
  if not public.ho_can_see(p_id) then raise exception 'You are not on this handover.'; end if;
  if p_decision not in ('approved', 'changes', 'more_time') then raise exception 'Choose an answer.'; end if;
  if p_decision = 'more_time' and (p_by is null or p_by < current_date or p_by > current_date + 60) then raise exception 'Pick the day you will answer by, within 60 days.'; end if;
  if p_decision = 'changes' and coalesce(trim(p_note), '') = '' then raise exception 'Say what to change.'; end if;
  insert into public.handover_people (handover_id, user_id, decision, review_by) values (p_id, auth.uid(), p_decision, case when p_decision = 'more_time' then p_by end)
  on conflict (handover_id, user_id) do update set decision = excluded.decision, review_by = excluded.review_by, nudged_at = null;
  insert into public.handover_posts (handover_id, author_id, kind, body) values (p_id, auth.uid(), 'decision', w || coalesce('. ' || nullif(trim(p_note), ''), '.'));
  update public.handovers set moved_at = now(), nudged_at = null where id = p_id returning title into t;
  perform public.ho_tell(p_id, public.ho_name(auth.uid()) || ' · ' || t, w || coalesce('. ' || nullif(trim(p_note), ''), '.'));
end $$;

-- "Work with us": join as a helper.
create or replace function public.ho_help(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.ho_can_see(p_id) then raise exception 'You are not on this handover.'; end if;
  insert into public.handover_people (handover_id, user_id, role) values (p_id, auth.uid(), 'helper') on conflict (handover_id, user_id) do update set role = 'helper';
  insert into public.handover_posts (handover_id, author_id, kind, body) values (p_id, auth.uid(), 'note', 'I want to work on this with you.');
  select title into t from public.handovers where id = p_id;
  perform public.ho_tell(p_id, '🙌 ' || public.ho_name(auth.uid()) || ' wants to work on ' || t, 'Working alongside the team.');
end $$;

-- Book a consulting session about this project with the person responsible.
create or replace function public.ho_consult(p_id uuid, p_when timestamptz, p_minutes int, p_note text) returns uuid language plpgsql security definer set search_path = public as $$
declare h public.handovers; v uuid; o uuid;
begin
  if not public.ho_can_see(p_id) then raise exception 'You are not on this handover.'; end if;
  if p_when is null or p_when < now() then raise exception 'Pick a day and time that is still ahead.'; end if;
  select * into h from public.handovers where id = p_id;
  o := case when h.holder_id <> auth.uid() then h.holder_id else coalesce(nullif(h.from_id, auth.uid()), nullif(h.created_by, auth.uid()), public.ho_keeper(auth.uid())) end;
  insert into public.meetings (title, agenda, host_id, kind, scheduled_for, duration_minutes, link_join)
  values ('Consulting: ' || h.title, nullif(left(trim(p_note), 600), ''), auth.uid(), 'scheduled', p_when, least(greatest(coalesce(p_minutes, 30), 15), 120), false) returning id into v;
  insert into public.meeting_invites (meeting_id, user_id, response) values (v, auth.uid(), 'yes');
  insert into public.meeting_invites (meeting_id, user_id) select v, o where o is not null on conflict do nothing;
  insert into public.handover_posts (handover_id, author_id, kind, body, url)
  values (p_id, auth.uid(), 'consult', 'Consulting session requested for ' || to_char(p_when at time zone 'America/Chicago', 'Dy Mon FMDD, FMHH12:MI AM') || ' (Austin time).', '/meet/' || v);
  if o is not null then insert into public.notifications (user_id, kind, title, body, link)
    values (o, 'meeting', '🗓 ' || public.ho_name(auth.uid()) || ' wants a consulting session', h.title || ' · ' || to_char(p_when at time zone 'America/Chicago', 'Dy Mon FMDD, FMHH12:MI AM') || ' (Austin time). Accept or decline in Meetings.', '/meetings'); end if;
  return v;
end $$;

-- Names for a handover's screens, and the list for the current person.
create or replace function public.ho_people(p_id uuid) returns table (id uuid, name text, account_type text, title text, role text, decision text, review_by date)
language sql stable security definer set search_path = public as $$
  select p.id, public.ho_name(p.id), p.account_type, public.ho_role(p.id), hp.role, hp.decision, hp.review_by
  from public.profiles p left join public.handover_people hp on hp.handover_id = p_id and hp.user_id = p.id
  where public.ho_can_see(p_id) and p.id in (
    select unnest(array[created_by, from_id, holder_id]) from public.handovers where handovers.id = p_id
    union select user_id from public.handover_people where handover_id = p_id union select author_id from public.handover_posts where handover_id = p_id
    union select to_id from public.handover_posts where handover_id = p_id) $$;
create or replace function public.ho_list() returns table (id uuid, title text, stage text, status text, progress int, next_move text, due_date date, to_ai boolean, color_a text, color_b text,
  holder_id uuid, holder text, holder_role text, sender text, moved_at timestamptz, my_role text, my_decision text)
language sql stable security definer set search_path = public as $$
  select h.id, h.title, h.stage, case when h.status = 'final' and not public.cvn_is_team() then 'review' else h.status end, h.progress, h.next_move, h.due_date, h.to_ai, h.color_a, h.color_b, h.holder_id, public.ho_name(h.holder_id), public.ho_role(h.holder_id), public.ho_name(h.from_id), h.moved_at, hp.role, hp.decision
  from public.handovers h left join public.handover_people hp on hp.handover_id = h.id and hp.user_id = auth.uid()
  where public.ho_can_see(h.id) order by h.moved_at desc limit 300 $$;

-- Who has this project or book right now? For anyone who can see that project or book.
create or replace function public.ho_who(p_project uuid, p_book uuid) returns table (id uuid, holder_id uuid, name text, role text, mine boolean, can_open boolean)
language sql stable security definer set search_path = public as $$
  select h.id, h.holder_id, public.ho_name(h.holder_id), public.ho_role(h.holder_id), h.holder_id = auth.uid(), public.ho_can_see(h.id) from public.handovers h
  where h.status <> 'done' and ((h.project_id = p_project and public.prj_can_see(p_project)) or (h.book_id = p_book and public.book_can_see(p_book))) limit 1 $$;

-- Nothing is left unattended ------------------------------------------------------------------------
-- Every hour: not taken after 24 hours, no movement for 3 days, past due, or a reviewer's day has passed.
create or replace function public.ho_sweep() returns void language plpgsql security definer set search_path = public as $$
declare h record; why text;
begin
  for h in select * from public.handovers where status <> 'done' and (nudged_at is null or nudged_at < now() - interval '24 hours')
    and ((status = 'waiting' and passed_at < now() - interval '24 hours') or (status <> 'waiting' and (moved_at < now() - interval '3 days' or due_date < current_date))) loop
    why := case when h.status = 'waiting' then 'Nobody has said “Got it” yet.' when h.due_date < current_date then 'It is past its date.' else 'No movement for ' || extract(day from now() - h.moved_at)::int || ' days.' end;
    insert into public.notifications (user_id, kind, title, body, link)
    select id, 'handover', '⏰ Needs you: ' || h.title, why || ' Next move: ' || left(h.next_move, 140), '/handover/' || h.id from public.profiles
    where status = 'approved' and (id = h.holder_id or account_type = 'owner' or chair is not null);
    update public.handovers set nudged_at = now() where id = h.id;
  end loop;
  with late as (update public.handover_people hp set nudged_at = now() from public.handovers x
    where x.id = hp.handover_id and x.status <> 'done' and hp.decision = 'more_time' and hp.review_by <= current_date and hp.nudged_at is null returning hp.user_id, x.id, x.title)
  insert into public.notifications (user_id, kind, title, body, link)
  select user_id, 'handover', '👀 Your answer is due: ' || title, 'Approve it, ask for a change, or take more time.', '/handover/' || id from late;
end $$;

-- If a member's account is removed, the Owner or Admin Executive takes over what they were holding.
create or replace function public.ho_member_leaves() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.handovers set holder_id = coalesce(public.ho_keeper(old.id), holder_id), status = case when status = 'done' then status else 'waiting' end, passed_at = now(), nudged_at = null where holder_id = old.id;
  return old;
end $$;
drop trigger if exists ho_member_leaves on public.profiles;
create trigger ho_member_leaves before delete on public.profiles for each row execute function public.ho_member_leaves();

revoke execute on function public.ho_name(uuid), public.ho_keeper(uuid), public.ho_tell(uuid, text, text), public.ho_target(text, uuid, uuid), public.ho_role(uuid), public.ho_can_reach(uuid, uuid), public.ho_tell_team(uuid, text, text), public.ho_sweep(), public.ho_member_leaves() from public, anon, authenticated;
revoke execute on function public.ho_can_see(uuid, uuid), public.ho_can_manage(uuid), public.ho_create(jsonb, uuid[], text[]), public.ho_accept(uuid), public.ho_pass(uuid, text, uuid, text),
  public.ho_progress(uuid, int, text, text, text, text), public.ho_post(uuid, text, text, text, text, text, boolean), public.ho_screen(uuid, boolean), public.ho_review(uuid, text, date, text),
  public.ho_help(uuid), public.ho_final(uuid, boolean, text), public.ho_freelancer(uuid, uuid, text, text, text, text), public.ho_contacts(uuid), public.ho_who(uuid, uuid), public.ho_consult(uuid, timestamptz, int, text), public.ho_people(uuid), public.ho_list() from public, anon;
grant execute on function public.ho_can_see(uuid, uuid), public.ho_can_manage(uuid), public.ho_create(jsonb, uuid[], text[]), public.ho_accept(uuid), public.ho_pass(uuid, text, uuid, text),
  public.ho_progress(uuid, int, text, text, text, text), public.ho_post(uuid, text, text, text, text, text, boolean), public.ho_screen(uuid, boolean), public.ho_review(uuid, text, date, text),
  public.ho_help(uuid), public.ho_final(uuid, boolean, text), public.ho_freelancer(uuid, uuid, text, text, text, text), public.ho_contacts(uuid), public.ho_who(uuid, uuid), public.ho_consult(uuid, timestamptz, int, text), public.ho_people(uuid), public.ho_list() to authenticated;

-- Files for a handover live in cvn-files/hand/<handover id>/, for the people on it. Voice notes need two more sound types.
create or replace function public.cvn_file_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(p_name, '/');
begin
  if array_length(parts, 1) < 3 or parts[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  if public.cvn_is_master() then return true; end if;
  if parts[1] = 'meet' then return public.meet_can_join(parts[2]::uuid); end if;
  if parts[1] = 'chat' then return public.chat_is_member(parts[2]::uuid); end if;
  if parts[1] = 'typing' then return (parts[2]::uuid = auth.uid() and public.cafe_team()) or public.typing_can_review(parts[2]::uuid); end if;
  if parts[1] = 'hand' then return public.ho_can_see(parts[2]::uuid); end if;
  return false;
end $$;
update storage.buckets set allowed_mime_types = (select array_agg(distinct t) from unnest(allowed_mime_types || array['audio/webm', 'audio/ogg']) t) where id = 'cvn-files';

-- Live screens: everyone on a handover sees changes as they happen (row rules above still apply).
alter publication supabase_realtime add table public.handovers, public.handover_posts, public.handover_people, public.handover_freelancers;
create trigger zz_audit after insert or delete or update on public.handovers for each row execute function public.cvn_audit_row();
select cron.schedule('handover_sweep_hourly', '23 * * * *', 'select public.ho_sweep()');
