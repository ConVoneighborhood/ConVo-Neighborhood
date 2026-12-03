-- Business Packaging: a business side inside the Job Seeker pipeline.
-- A job seeker can choose (only by their own choice) to invest part of their earnings in their own business or side hustle with CVN.
-- The firm checks off each packaging step as it is delivered. The checklist template is editable by the desk.

alter table public.career_profiles
  add column if not exists bp_opt_in boolean not null default false,
  add column if not exists bp_opted_at timestamptz,
  add column if not exists bp_business_name text,
  add column if not exists bp_kind text check (bp_kind is null or bp_kind in ('business', 'side_hustle')),
  add column if not exists bp_idea text;

create table if not exists public.bp_steps (
  id uuid primary key default gen_random_uuid(),
  position int not null default 0,
  title text not null check (length(trim(title)) > 0),
  detail text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.bp_steps (position, title, detail)
select * from (values
  (1, 'Business idea & goals session', 'Talk through the business or side hustle, the goals and the budget.'),
  (2, 'Business name & structure', 'Pick the name and how the business will be set up.'),
  (3, 'Business plan', 'A CVN business plan for the business.'),
  (4, 'Brand identity', 'Logo, colors and fonts.'),
  (5, 'Registration filed', 'Business registered and tax ID filed. (CVN never stores ID numbers here.)'),
  (6, 'Website or online storefront', 'A live site or shop.'),
  (7, 'Marketing kit', 'Social media profiles and launch content.'),
  (8, 'First offer & pricing', 'The first product or service and its price.'),
  (9, 'Launch', 'Open for business and land the first customer.')
) v(position, title, detail)
where not exists (select 1 from public.bp_steps);

create table if not exists public.bp_progress (
  user_id uuid references public.career_profiles (user_id) on delete cascade,
  step_id uuid references public.bp_steps (id) on delete cascade,
  done boolean not null default true,
  done_at timestamptz not null default now(),
  done_by uuid references public.profiles (id) default auth.uid(),
  note text,
  primary key (user_id, step_id)
);

alter table public.bp_steps enable row level security;
alter table public.bp_progress enable row level security;
drop policy if exists bp_steps_read on public.bp_steps;
create policy bp_steps_read on public.bp_steps for select to authenticated using (true);
drop policy if exists bp_steps_desk on public.bp_steps;
create policy bp_steps_desk on public.bp_steps for all to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());
drop policy if exists bp_progress_read on public.bp_progress;
create policy bp_progress_read on public.bp_progress for select to authenticated using (public.car_can_see(user_id));

-- Only the member can switch Business Packaging on or off (by their own choice). Staff keep their other controls.
create or replace function public.career_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is not null and auth.uid() <> new.user_id then
    new.bp_opt_in := old.bp_opt_in;
    new.bp_opted_at := old.bp_opted_at;
  elsif new.bp_opt_in and not old.bp_opt_in then
    new.bp_opted_at := now();
  end if;
  if auth.uid() is null or public.car_can_manage(new.user_id) then return new; end if;
  new.consultant_id := old.consultant_id;
  new.stage := old.stage;
  new.intake_complete := old.intake_complete;
  new.next_step := old.next_step;
  return new;
end $$;

create or replace function public.notify_bp_opt_in()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if new.bp_opt_in and not old.bp_opt_in then
    select coalesce(professional_name, email) into who from public.profiles where id = new.user_id;
    if new.consultant_id is not null then
      insert into public.notifications (user_id, kind, title, body, link)
      values (new.consultant_id, 'business', who || ' started Business Packaging', coalesce(new.bp_business_name, new.bp_idea), '/career/' || new.user_id || '#business');
    end if;
    perform public.cvn_notify(array['owner', 'admin', 'admin_assistant'], 'business', who || ' started Business Packaging',
      coalesce(new.bp_business_name, new.bp_idea), '/career/' || new.user_id || '#business');
  end if;
  return new;
end $$;
drop trigger if exists notify_bp_opt_in on public.career_profiles;
create trigger notify_bp_opt_in after update of bp_opt_in on public.career_profiles for each row execute function public.notify_bp_opt_in();

-- The consultant or the desk checks a step off (or un-checks it).
create or replace function public.bp_check(p_user uuid, p_step uuid, p_done boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.car_can_manage(p_user) then raise exception 'Only the consultant or the desk can check off packaging steps'; end if;
  if not exists (select 1 from public.career_profiles where user_id = p_user and bp_opt_in) then
    raise exception 'This member has not chosen Business Packaging';
  end if;
  if p_done then
    insert into public.bp_progress (user_id, step_id, done, done_at, done_by, note) values (p_user, p_step, true, now(), auth.uid(), nullif(trim(p_note), ''))
    on conflict (user_id, step_id) do update set done = true, done_at = now(), done_by = auth.uid(), note = coalesce(nullif(trim(p_note), ''), bp_progress.note);
    select title into t from public.bp_steps where id = p_step;
    insert into public.notifications (user_id, kind, title, link) values (p_user, 'business', '✅ Business Packaging: ' || t || ' is done', '/career#business');
  else
    delete from public.bp_progress where user_id = p_user and step_id = p_step;
  end if;
end $$;
revoke execute on function public.bp_check(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.bp_check(uuid, uuid, boolean, text) to authenticated;

-- Pipeline now shows Business Packaging.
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
    c.bp_opt_in, c.bp_business_name, c.bp_kind,
    (select count(*) from public.bp_progress x join public.bp_steps s on s.id = x.step_id where x.user_id = c.user_id and s.active),
    (select count(*) from public.bp_steps s where s.active)
  from public.career_profiles c join public.profiles p on p.id = c.user_id
  left join public.profiles k on k.id = c.consultant_id
  where public.car_can_manage(c.user_id)
  order by c.updated_at desc;
$$;
revoke execute on function public.car_pipeline() from public, anon;
grant execute on function public.car_pipeline() to authenticated;
grant select, insert, update, delete on public.bp_steps to authenticated;
grant select on public.bp_progress to authenticated;
