-- My goals: career and personal goals each Resident, partner and staff member keeps and checks off.
-- A goal is private to its owner. Turning on "shared" lets their supervisor and the desk see that one goal.
create table if not exists public.my_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  area text not null default 'career' check (area in ('career', 'personal')),
  title text not null check (length(trim(title)) between 1 and 200),
  detail text check (detail is null or length(detail) <= 1000),
  due_date date,
  shared boolean not null default false,
  done boolean not null default false,
  done_at timestamptz,
  position int not null default 100,
  created_at timestamptz not null default now()
);
create index if not exists my_goals_user on public.my_goals (user_id, done, position);
create or replace function public.my_goals_stamp()
returns trigger language plpgsql set search_path = public as $$
begin
  if not new.done then new.done_at := null;
  elsif tg_op = 'INSERT' or not old.done then new.done_at := now();
  else new.done_at := old.done_at; end if;
  return new;
end $$;
drop trigger if exists my_goals_stamp on public.my_goals;
create trigger my_goals_stamp before insert or update on public.my_goals for each row execute function public.my_goals_stamp();
alter table public.my_goals enable row level security;
drop policy if exists my_goals_own on public.my_goals;
create policy my_goals_own on public.my_goals for all to authenticated
  using (user_id = auth.uid() and public.cafe_team()) with check (user_id = auth.uid() and public.cafe_team());

-- Goals other people chose to share with the person asking.
create or replace function public.goals_shared()
returns table (id uuid, user_id uuid, name text, area text, title text, detail text, due_date date, done boolean, done_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.user_id, coalesce(p.professional_name, p.email), g.area, g.title, g.detail, g.due_date, g.done, g.done_at
  from public.my_goals g join public.profiles p on p.id = g.user_id
  where g.shared and g.user_id <> auth.uid() and (public.cvn_is_desk() or (public.cafe_team() and p.supervisor_id = auth.uid()))
  order by 3, g.done, g.due_date nulls last, g.position limit 500;
$$;
revoke all on public.my_goals from anon, authenticated;
grant select, insert, update, delete on public.my_goals to authenticated;
revoke execute on function public.goals_shared() from public, anon;
grant execute on function public.goals_shared() to authenticated;
revoke execute on function public.my_goals_stamp() from public, anon, authenticated;
