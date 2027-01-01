-- 1. Page-turning books: the text of a book, loaded from its EPUB by someone who manages books. Read only through book_text().
create table if not exists public.book_pages (
  book_id uuid primary key references public.books (id) on delete cascade,
  html text not null check (length(html) between 20 and 6000000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.book_pages enable row level security;
revoke all on public.book_pages from anon, authenticated;
create or replace function public.book_can_read(p_book uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.book_can_see(p_book) or exists (select 1 from public.book_access where book_id = p_book and user_id = auth.uid() and status = 'approved') $$;
create or replace function public.book_text(p_book uuid) returns text language sql stable security definer set search_path = public as $$
  select html from public.book_pages where book_id = p_book and public.book_can_read(p_book) $$;
create or replace function public.book_paged() returns setof uuid language sql stable security definer set search_path = public as $$
  select book_id from public.book_pages where auth.uid() is not null and public.book_can_read(book_id) $$;
create or replace function public.book_text_save(p_book uuid, p_html text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.book_can_manage(p_book) then raise exception 'Only people who manage books can load one'; end if;
  insert into public.book_pages (book_id, html, updated_by) values (p_book, p_html, auth.uid())
  on conflict (book_id) do update set html = excluded.html, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- 2. Software Internet Pathways: the sites we run, each person's steps per site, and practice drafts sent for review.
create table if not exists public.path_sites (
  id text primary key, name text not null, live_url text check (live_url is null or live_url ~ '^https://'),
  repo text, branch text, vercel text, notes text, position int not null default 100, active boolean not null default true
);
create table if not exists public.path_done (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  site_id text not null references public.path_sites (id) on delete cascade,
  step text not null check (length(step) <= 40), done_at timestamptz not null default now(), primary key (user_id, site_id, step)
);
create table if not exists public.path_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  site_id text references public.path_sites (id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 120),
  html text not null default '' check (length(html) <= 60000), css text not null default '' check (length(css) <= 60000), js text not null default '' check (length(js) <= 60000),
  status text not null default 'draft' check (status in ('draft', 'sent', 'changes', 'approved')),
  review text check (length(review) <= 1000), reviewed_by uuid references public.profiles (id) on delete set null, updated_at timestamptz not null default now()
);
create index if not exists path_drafts_user on public.path_drafts (user_id, updated_at desc);
alter table public.path_sites enable row level security;
alter table public.path_done enable row level security;
alter table public.path_drafts enable row level security;
revoke all on public.path_sites, public.path_done, public.path_drafts from anon;
drop policy if exists path_sites_read on public.path_sites;
create policy path_sites_read on public.path_sites for select to authenticated using (public.work_team());
drop policy if exists path_sites_desk on public.path_sites;
create policy path_sites_desk on public.path_sites for all to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());
drop policy if exists path_done_own on public.path_done;
create policy path_done_own on public.path_done for all to authenticated using (user_id = auth.uid() and public.work_team()) with check (user_id = auth.uid() and public.work_team());
drop policy if exists path_done_desk on public.path_done;
create policy path_done_desk on public.path_done for select to authenticated using (public.cvn_is_desk());
drop policy if exists path_drafts_read on public.path_drafts;
create policy path_drafts_read on public.path_drafts for select to authenticated using ((user_id = auth.uid() and public.work_team()) or (public.cvn_is_desk() and status <> 'draft'));
-- Drafts are written and reviewed only through these.
create or replace function public.path_save(p_id uuid, p_site text, p_title text, p_html text, p_css text, p_js text, p_send boolean) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; who text;
begin
  if not public.work_team() then raise exception 'Not allowed'; end if;
  if p_id is null then
    if (select count(*) from public.path_drafts where user_id = auth.uid()) >= 100 then raise exception 'You have 100 drafts. Delete one first.'; end if;
    insert into public.path_drafts (site_id, title, html, css, js, status) values (nullif(p_site, ''), trim(p_title), p_html, p_css, p_js, case when p_send then 'sent' else 'draft' end) returning id into v;
  else
    update public.path_drafts set site_id = nullif(p_site, ''), title = trim(p_title), html = p_html, css = p_css, js = p_js,
      status = case when p_send then 'sent' when status = 'approved' then 'draft' else status end, updated_at = now() where id = p_id and user_id = auth.uid() returning id into v;
    if v is null then raise exception 'That draft is not yours'; end if;
  end if;
  if p_send then
    select coalesce(professional_name, email) into who from public.profiles where id = auth.uid();
    perform public.cvn_notify(array['owner', 'admin_assistant'], 'pathways', '🛠 ' || who || ' sent work for review: ' || trim(p_title), (select name from public.path_sites where id = nullif(p_site, '')), '/pathways?tab=review');
  end if;
  return v;
end $$;
create or replace function public.path_review(p_id uuid, p_ok boolean, p_note text) returns void language plpgsql security definer set search_path = public as $$
declare d public.path_drafts;
begin
  if not public.cvn_is_desk() then raise exception 'Only the Owner or an Admin Executive reviews work'; end if;
  update public.path_drafts set status = case when p_ok then 'approved' else 'changes' end, review = nullif(trim(p_note), ''), reviewed_by = auth.uid() where id = p_id and status = 'sent' returning * into d;
  if d.id is null then raise exception 'That work is not waiting for review'; end if;
  insert into public.notifications (user_id, kind, title, body, link) values (d.user_id, 'pathways', case when p_ok then '✅ Approved: ' else '✏️ Changes asked for: ' end || d.title, d.review, '/pathways?tab=practice');
end $$;
create or replace function public.path_delete(p_id uuid) returns void language sql security definer set search_path = public as $$
  delete from public.path_drafts where id = p_id and user_id = auth.uid() $$;
revoke execute on function public.book_can_read(uuid), public.book_text(uuid), public.book_paged(), public.book_text_save(uuid, text), public.path_save(uuid, text, text, text, text, text, boolean), public.path_review(uuid, boolean, text), public.path_delete(uuid) from public, anon;
grant execute on function public.book_can_read(uuid), public.book_text(uuid), public.book_paged(), public.book_text_save(uuid, text), public.path_save(uuid, text, text, text, text, text, boolean), public.path_review(uuid, boolean, text), public.path_delete(uuid) to authenticated;
-- The list of sites itself is filled in directly in the database, not in this public file.
