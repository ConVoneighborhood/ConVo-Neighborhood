-- Ghostwriting development department: book projects, ghostwriters, drafts and compliance.
-- Mirrors OCD → "Our Books Compliance". Anyone can buy a book from CVN (client_id), or it can be a CVN-owned title.

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  brand text,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'with_ghostwriter', 'in_review', 'completed', 'published', 'on_hold')),
  priority text not null default 'immediate' check (priority in ('immediate', 'normal', 'research', 'low')),
  start_date date,
  deadline date,
  ghostwriter_id uuid references public.profiles (id) on delete set null,
  ghostwriter_name text,
  client_id uuid references public.profiles (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  author text default 'ConVo Neighborhood',
  overview text,
  notes text,
  doc_url text,
  cover_url text,
  published_url text,
  partnership_links text,
  price numeric(12, 2),
  owned_reference text,
  source text default 'portal',
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists books_title_key on public.books (lower(title));

-- Compliance checklist (editable template, like Business Packaging).
create table if not exists public.book_steps (
  id uuid primary key default gen_random_uuid(),
  position int not null default 0,
  title text not null,
  detail text,
  active boolean not null default true
);
insert into public.book_steps (position, title, detail)
select * from (values
  (1, 'Outline & table of contents', null),
  (2, 'Full draft written', null),
  (3, 'Edited & proofread', null),
  (4, 'Professional layout', 'Centered title page, copyright page, dedication, styled table of contents, chapters on their own pages'),
  (5, 'Dedication', null),
  (6, 'Introduction', null),
  (7, 'Conclusion', null),
  (8, 'Book cover', null),
  (9, 'Copyright registered', null),
  (10, 'ISBN', null),
  (11, 'Published', 'Live on a sales platform or delivered to the client'),
  (12, 'Logged in OCD Our Books Compliance', null)
) v(position, title, detail)
where not exists (select 1 from public.book_steps);

create table if not exists public.book_progress (
  book_id uuid references public.books (id) on delete cascade,
  step_id uuid references public.book_steps (id) on delete cascade,
  done_at timestamptz not null default now(),
  done_by uuid references public.profiles (id) default auth.uid(),
  primary key (book_id, step_id)
);

create or replace function public.book_can_manage(p_book uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_desk() or exists (
    select 1 from public.profiles me where me.id = auth.uid() and me.status = 'approved' and (
      me.account_type = 'c_suite'
      or exists (select 1 from public.cvn_departments d where d.name = 'Ghostwriting & Books' and d.lead_id = auth.uid())));
$$;
create or replace function public.book_can_work(p_book uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.book_can_manage(p_book) or exists (
    select 1 from public.books b join public.profiles me on me.id = auth.uid()
    where b.id = p_book and b.ghostwriter_id = auth.uid() and me.status = 'approved');
$$;
create or replace function public.book_can_see(p_book uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.book_can_work(p_book) or exists (
    select 1 from public.books b join public.profiles me on me.id = auth.uid()
    where b.id = p_book and b.client_id = auth.uid() and me.status = 'approved');
$$;

alter table public.books enable row level security;
alter table public.book_steps enable row level security;
alter table public.book_progress enable row level security;
drop policy if exists books_read on public.books;
create policy books_read on public.books for select to authenticated using (public.book_can_see(id));
drop policy if exists books_add on public.books;
create policy books_add on public.books for insert to authenticated with check (public.book_can_manage(null));
drop policy if exists books_edit on public.books;
create policy books_edit on public.books for update to authenticated using (public.book_can_work(id)) with check (public.book_can_work(id));
drop policy if exists books_remove on public.books;
create policy books_remove on public.books for delete to authenticated using (public.book_can_manage(id));
drop policy if exists book_steps_read on public.book_steps;
create policy book_steps_read on public.book_steps for select to authenticated using (true);
drop policy if exists book_progress_read on public.book_progress;
create policy book_progress_read on public.book_progress for select to authenticated using (public.book_can_see(book_id));
drop policy if exists book_progress_write on public.book_progress;
create policy book_progress_write on public.book_progress for all to authenticated using (public.book_can_work(book_id)) with check (public.book_can_work(book_id));

-- Ghostwriters may update their book's work fields only; managers change anything.
create or replace function public.book_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text;
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and auth.uid() is not null and not public.book_can_manage(new.id) then
    new.title := old.title; new.brand := old.brand; new.priority := old.priority; new.start_date := old.start_date; new.deadline := old.deadline;
    new.ghostwriter_id := old.ghostwriter_id; new.client_id := old.client_id; new.project_id := old.project_id; new.price := old.price;
    new.owned_reference := old.owned_reference; new.partnership_links := old.partnership_links;
    if new.status = 'published' and old.status <> 'published' then new.status := old.status; end if;
  end if;
  if tg_op = 'INSERT' or new.ghostwriter_id is distinct from old.ghostwriter_id then
    if new.ghostwriter_id is not null then
      insert into public.notifications (user_id, kind, title, body, link)
      values (new.ghostwriter_id, 'book', '📚 You are ghostwriting: ' || new.title, case when new.deadline is not null then 'Deadline ' || to_char(new.deadline, 'Mon DD, YYYY') end, '/books/' || new.id);
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.client_id is not null then
      insert into public.notifications (user_id, kind, title, link)
      values (new.client_id, 'book', 'Your book "' || new.title || '" is now ' || replace(new.status, '_', ' '), '/books/' || new.id);
    end if;
    if new.status = 'in_review' then
      select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
      perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'book', '📚 Ready for review: ' || new.title, 'From ' || coalesce(who, 'the ghostwriter'), '/books/' || new.id);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists book_guard on public.books;
create trigger book_guard before insert or update on public.books for each row execute function public.book_guard();

do $$ declare t text; begin
  foreach t in array array['books', 'book_steps', 'book_progress'] loop
    execute format('drop policy if exists master_all on public.%I', t);
    execute format('create policy master_all on public.%I for all to authenticated using (public.cvn_is_master()) with check (public.cvn_is_master())', t);
    if exists (select 1 from pg_proc where proname = 'cvn_audit_row') then
      execute format('drop trigger if exists zz_audit on public.%I', t);
      execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.cvn_audit_row()', t);
    end if;
  end loop;
end $$;

-- Book steps editable by masters (master_all) and the desk.
drop policy if exists book_steps_desk on public.book_steps;
create policy book_steps_desk on public.book_steps for all to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());

do $$ declare f text; begin
  foreach f in array array['book_can_manage(uuid)', 'book_can_work(uuid)', 'book_can_see(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant select, insert, update, delete on public.books, public.book_steps, public.book_progress to authenticated;

-- Where to sync from (OCD → Our Books Compliance).
insert into public.cvn_settings (key, value) values ('books', jsonb_build_object(
  'ocd_sheet_id', '1krjnyLkdCZhWmQe65gqgzinzH-jHxSb3oQyqjhZho4c', 'ocd_tab', 'Our Books Compliance'))
on conflict (key) do nothing;

update public.cvn_integrations set status = 'connected', notes = 'Books live in the portal (📚 Books). Sync from OCD with “Import from OCD”.'
where name = 'Ghostwriting development department';
insert into public.cvn_integrations (name, purpose, feeds, status, phase, link, position, notes)
select 'Ghostwriting development department', 'Book projects, drafts and compliance', 'OCD Our Books Compliance', 'connected', 5,
  'https://docs.google.com/spreadsheets/d/1krjnyLkdCZhWmQe65gqgzinzH-jHxSb3oQyqjhZho4c', 15, 'Books live in the portal (📚 Books). Sync from OCD with “Import from OCD”.'
where not exists (select 1 from public.cvn_integrations where name = 'Ghostwriting development department');
