-- Business Packaging for everyone: job seekers, Residents, Kinfolks, Neighbors, the team. Anyone can buy from CVN.
-- Moves Business Packaging out of the career launchpad into its own table keyed by member.

create table if not exists public.bp_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  opt_in boolean not null default false,
  opted_at timestamptz,
  business_name text,
  kind text check (kind is null or kind in ('business', 'side_hustle')),
  idea text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Carry over anyone who started it from the job seeker launchpad.
insert into public.bp_members (user_id, opt_in, opted_at, business_name, kind, idea)
select user_id, bp_opt_in, bp_opted_at, bp_business_name, bp_kind, bp_idea from public.career_profiles
where bp_opt_in or bp_opted_at is not null or bp_business_name is not null
on conflict (user_id) do nothing;

drop trigger if exists notify_bp_opt_in on public.career_profiles;
drop function if exists public.notify_bp_opt_in();
create or replace function public.career_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null or public.car_can_manage(new.user_id) then return new; end if;
  new.consultant_id := old.consultant_id;
  new.stage := old.stage;
  new.intake_complete := old.intake_complete;
  new.next_step := old.next_step;
  return new;
end $$;

alter table public.bp_progress drop constraint if exists bp_progress_user_id_fkey;
alter table public.bp_progress add constraint bp_progress_user_id_fkey foreign key (user_id) references public.profiles (id) on delete cascade;

-- Who helps a member with Business Packaging: the desk, plus their job consultant, SE mentor/upline or Kinfolk relationship owner.
create or replace function public.bp_can_manage(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_desk() or public.car_can_manage(p_user) or public.se_can_manage(p_user)
    or exists (select 1 from public.kinfolk_profiles k join public.profiles me on me.id = auth.uid()
               where k.user_id = p_user and k.relationship_owner_id = auth.uid() and me.status = 'approved');
$$;
create or replace function public.bp_can_see(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (p_user = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and status = 'approved'))
      or public.bp_can_manage(p_user);
$$;

alter table public.bp_members enable row level security;
drop policy if exists bp_members_read on public.bp_members;
create policy bp_members_read on public.bp_members for select to authenticated using (public.bp_can_see(user_id));
drop policy if exists bp_members_add on public.bp_members;
create policy bp_members_add on public.bp_members for insert to authenticated with check (user_id = auth.uid() and public.bp_can_see(user_id));
drop policy if exists bp_members_edit on public.bp_members;
create policy bp_members_edit on public.bp_members for update to authenticated using (public.bp_can_see(user_id)) with check (public.bp_can_see(user_id));
drop policy if exists bp_progress_read on public.bp_progress;
create policy bp_progress_read on public.bp_progress for select to authenticated using (public.bp_can_see(user_id));

-- Only the member switches it on or off (by their own choice).
create or replace function public.bp_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and auth.uid() is not null and auth.uid() <> new.user_id then
    new.opt_in := old.opt_in; new.opted_at := old.opted_at;
  elsif new.opt_in and (tg_op = 'INSERT' or not old.opt_in) then
    new.opted_at := now();
  end if;
  return new;
end $$;
drop trigger if exists bp_guard on public.bp_members;
create trigger bp_guard before insert or update on public.bp_members for each row execute function public.bp_guard();

create or replace function public.notify_bp_member()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text; typ text; helper uuid;
begin
  if new.opt_in and (tg_op = 'INSERT' or not old.opt_in) then
    select coalesce(professional_name, email), account_type into who, typ from public.profiles where id = new.user_id;
    select coalesce((select consultant_id from public.career_profiles where user_id = new.user_id),
                    (select supervisor_id from public.profiles where id = new.user_id and account_type = 'resident'),
                    (select relationship_owner_id from public.kinfolk_profiles where user_id = new.user_id)) into helper;
    if helper is not null then
      insert into public.notifications (user_id, kind, title, body, link)
      values (helper, 'business', who || ' started Business Packaging', coalesce(new.business_name, new.idea), '/business/' || new.user_id);
    end if;
    insert into public.notifications (user_id, kind, title, body, link)
    select id, 'business', who || ' (' || replace(typ, '_', ' ') || ') started Business Packaging', coalesce(new.business_name, new.idea), '/business/' || new.user_id
    from public.profiles where account_type in ('owner', 'admin', 'admin_assistant') and status = 'approved'
      and id is distinct from helper and id <> new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists notify_bp_member on public.bp_members;
create trigger notify_bp_member after insert or update of opt_in on public.bp_members for each row execute function public.notify_bp_member();

create or replace function public.bp_check(p_user uuid, p_step uuid, p_done boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.bp_can_manage(p_user) then raise exception 'Only the member''s CVN helper or the desk can check off packaging steps'; end if;
  if not exists (select 1 from public.bp_members where user_id = p_user and opt_in) then
    raise exception 'This member has not chosen Business Packaging';
  end if;
  if p_done then
    insert into public.bp_progress (user_id, step_id, done, done_at, done_by, note) values (p_user, p_step, true, now(), auth.uid(), nullif(trim(p_note), ''))
    on conflict (user_id, step_id) do update set done = true, done_at = now(), done_by = auth.uid(), note = coalesce(nullif(trim(p_note), ''), bp_progress.note);
    select title into t from public.bp_steps where id = p_step;
    insert into public.notifications (user_id, kind, title, link) values (p_user, 'business', '✅ Business Packaging: ' || t || ' is done', '/business');
  else
    delete from public.bp_progress where user_id = p_user and step_id = p_step;
  end if;
end $$;

-- Firm view of everyone in Business Packaging.
create or replace function public.bp_pipeline()
returns table (user_id uuid, member_id text, name text, account_type text, paying boolean, opt_in boolean, opted_at timestamptz,
  business_name text, kind text, idea text, helper text, bp_done bigint, bp_total bigint, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.user_id, p.member_id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.account_type, p.paying, b.opt_in, b.opted_at,
    b.business_name, b.kind, b.idea,
    (select coalesce(h.professional_name, h.email) from public.profiles h where h.id = coalesce(
      (select consultant_id from public.career_profiles where user_id = b.user_id),
      (select supervisor_id from public.profiles where id = b.user_id and account_type = 'resident'),
      (select relationship_owner_id from public.kinfolk_profiles where user_id = b.user_id))),
    (select count(*) from public.bp_progress x join public.bp_steps s on s.id = x.step_id where x.user_id = b.user_id and s.active),
    (select count(*) from public.bp_steps s where s.active),
    b.updated_at
  from public.bp_members b join public.profiles p on p.id = b.user_id
  where public.bp_can_manage(b.user_id)
  order by b.opt_in desc, b.updated_at desc;
$$;

-- Job seeker pipeline reads Business Packaging from the new table.
drop function if exists public.car_pipeline();
create or replace function public.car_pipeline()
returns table (user_id uuid, member_id text, name text, email text, country text, account_type text, paying boolean,
  target_role text, consultant_id uuid, consultant text, stage text, intake_complete boolean,
  applications bigint, interviews bigint, next_step text, updated_at timestamptz,
  bp_opt_in boolean, bp_business_name text, bp_kind text, bp_done bigint, bp_total bigint)
language sql stable security definer set search_path = public as $$
  select c.user_id, p.member_id, coalesce(p.professional_name, split_part(p.email, '@', 1)), p.email, p.country, p.account_type, p.paying,
    c.target_role, c.consultant_id, coalesce(k.professional_name, k.email), c.stage, c.intake_complete,
    (select count(*) from public.job_applications a where a.user_id = c.user_id and a.status <> 'saved'),
    (select count(*) from public.job_applications a where a.user_id = c.user_id and a.status in ('interview', 'offer', 'hired')),
    c.next_step, c.updated_at,
    coalesce(b.opt_in, false), b.business_name, b.kind,
    (select count(*) from public.bp_progress x join public.bp_steps s on s.id = x.step_id where x.user_id = c.user_id and s.active),
    (select count(*) from public.bp_steps s where s.active)
  from public.career_profiles c join public.profiles p on p.id = c.user_id
  left join public.profiles k on k.id = c.consultant_id
  left join public.bp_members b on b.user_id = c.user_id
  where public.car_can_manage(c.user_id)
  order by c.updated_at desc;
$$;

alter table public.career_profiles drop column if exists bp_opt_in, drop column if exists bp_opted_at,
  drop column if exists bp_business_name, drop column if exists bp_kind, drop column if exists bp_idea;

do $$ declare f text; begin
  foreach f in array array['bp_can_manage(uuid)', 'bp_can_see(uuid)', 'bp_check(uuid, uuid, boolean, text)', 'bp_pipeline()', 'car_pipeline()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant select, insert, update on public.bp_members to authenticated;
