-- Handbook and marketing checklists, the Typing Room (practice, accounts, certificates) and the Claude desk.

-- 1. Checklists -------------------------------------------------------------------------------
create table if not exists public.check_items (
  id uuid primary key default gen_random_uuid(),
  list text not null check (list in ('desk', 'handbooks', 'marketing')),
  section text not null check (length(trim(section)) between 1 and 80),
  title text not null check (length(trim(title)) between 1 and 200),
  detail text check (detail is null or length(detail) <= 600),
  cadence text not null default 'once' check (cadence in ('once', 'daily', 'weekly', 'monthly')),
  position int not null default 100,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (list, section, title)
);
create table if not exists public.check_ticks (
  item_id uuid not null references public.check_items (id) on delete cascade,
  period date not null,
  done_by uuid references public.profiles (id) on delete set null default auth.uid(),
  done_at timestamptz not null default now(),
  primary key (item_id, period)
);

-- Repeating items start fresh each day, week (Monday) or month, on Austin time.
create or replace function public.check_period(p_cadence text)
returns date language sql stable set search_path = public as $$
  select case p_cadence
    when 'daily' then (now() at time zone 'America/Chicago')::date
    when 'weekly' then date_trunc('week', now() at time zone 'America/Chicago')::date
    when 'monthly' then date_trunc('month', now() at time zone 'America/Chicago')::date
    else date '2000-01-01' end;
$$;
-- The desk works both lists. The Marketing department (when there is one) works the marketing list.
create or replace function public.check_can(p_list text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_desk() or (p_list = 'marketing' and public.cvn_in_department('Marketing'));
$$;
alter table public.check_items enable row level security;
alter table public.check_ticks enable row level security;
drop policy if exists check_items_all on public.check_items;
create policy check_items_all on public.check_items for all to authenticated using (public.check_can(list)) with check (public.check_can(list));
drop policy if exists check_ticks_read on public.check_ticks;
create policy check_ticks_read on public.check_ticks for select to authenticated
  using (exists (select 1 from public.check_items i where i.id = item_id and public.check_can(i.list)));

create or replace function public.check_list(p_list text)
returns table (id uuid, section text, title text, detail text, cadence text, done boolean, done_at timestamptz, done_name text)
language sql stable security definer set search_path = public as $$
  select i.id, i.section, i.title, i.detail, i.cadence, t.item_id is not null, t.done_at, p.professional_name
  from public.check_items i
  left join public.check_ticks t on t.item_id = i.id and t.period = public.check_period(i.cadence)
  left join public.profiles p on p.id = t.done_by
  where i.list = p_list and i.active and public.check_can(p_list)
  order by i.position, i.title;
$$;
create or replace function public.check_set(p_item uuid, p_done boolean)
returns void language plpgsql security definer set search_path = public as $$
declare i public.check_items;
begin
  select * into i from public.check_items where id = p_item;
  if i.id is null or not public.check_can(i.list) then raise exception 'Not allowed'; end if;
  if p_done then
    insert into public.check_ticks (item_id, period) values (i.id, public.check_period(i.cadence)) on conflict do nothing;
  else
    delete from public.check_ticks where item_id = i.id and period = public.check_period(i.cadence);
  end if;
end $$;

-- Owner and Admin duties: only the desk can open this list (see check_can).
insert into public.check_items (list, section, title, detail, cadence, position, created_by) values
  ('desk', 'High priority', 'Gather what the permit form asks for',
   'Legal business name and structure, address, bank details, a list of what CVN sells, and the owner''s Social Security number or the business tax number (EIN). Type those numbers only on the state''s own site, never in a chat, email or Google Sheet.', 'once', 1, null),
  ('desk', 'High priority', 'Apply for the Texas sales tax permit',
   'Free, online: comptroller.texas.gov/taxes/permit (choose Apply for Permit via eSystems). Allow 2 to 3 weeks. The state may ask for a security bond. First check whether CVN already has a permit.', 'once', 2, null),
  ('desk', 'High priority', 'Call the Comptroller about each CVN service',
   '800-252-5555, Monday to Friday. Ask service by service: taxable or not? Their published rulings already say website design and hosting are taxable (20% of the charge is exempt), and so are logos and other finished art. Write down the date, the answer and who gave it. Ask for unclear ones in writing.', 'once', 3, null),
  ('desk', 'High priority', 'Turn on Stripe Tax',
   'After the permit arrives: in Stripe Tax add the business address, then the Texas registration, then the right tax category for each service. Texas is 6.25% plus up to 2% local, 8.25% at most. Let Stripe work out the rate.', 'once', 4, null),
  ('desk', 'High priority', 'Add tax to the preset prices, then open payments',
   'Prices stay as they are and tax is added on top. Turn tax on for every payment link, run one test order, then switch on card payments and the $25 priority hold on the website.', 'once', 5, null),
  ('desk', 'High priority', 'Review sales already made without tax',
   'Check past payments in Stripe, then add any cash, Cash App or invoice sales. Ask the Comptroller how to report taxable ones.', 'once', 6, null),
  ('desk', 'State and city compliance', 'Confirm the CVN business name is registered',
   'Sole proprietors and partnerships file an assumed name (DBA) with the Travis County Clerk. LLCs and corporations file with the Texas Secretary of State. Check every brand name CVN sells under.', 'once', 7, null),
  ('desk', 'State and city compliance', 'Check city, county and special licenses',
   'Texas has no general business license, but some work needs its own. Check City of Austin rules for running the business from the studio apartment, food at events, and insurance or financial broker services.', 'once', 8, null),
  ('desk', 'State and city compliance', 'Ask about Texas franchise tax and yearly filings',
   'Ask the Comptroller on the same call what CVN must file, and put each due date on the Company Schedule.', 'once', 9, null),
  ('desk', 'State and city compliance', 'Ask about sales to customers outside Texas',
   'Other states have their own sales tax rules. Ask when CVN would need to register in one.', 'once', 10, null),
  ('desk', 'State and city compliance', 'File and pay Texas sales tax',
   'The permit letter says monthly or quarterly. It is due by the 20th after the period ends. File even when nothing is owed. If CVN files quarterly, check this each month and confirm nothing is due.', 'monthly', 11, null)
on conflict (list, section, title) do nothing;

insert into public.check_items (list, section, title, detail, cadence, position, created_by)
select 'handbooks', s.name, v.title, v.detail, 'once', s.pos * 100 + v.n, null
from (values ('Kinfolks', 1, 'partners, brand ambassadors and mentors'), ('Neighbors', 2, 'clients, customers and prospects'),
  ('Residents', 3, 'contractors'), ('Job Seekers', 4, 'job consulting members'), ('Supervisors', 5, 'team leads who review Residents'),
  ('Admin Executives', 6, 'the people who run the firm day to day'), ('C-Suite, Board and Part Owners', 7, 'firm leadership')) s(name, pos, who)
cross join lateral (values
  (1, 'Outline the handbook', 'Use the Contractor Handbook structure. Written for ' || s.who || '.'),
  (2, 'Write the welcome, role and expectations', 'What this group does, what they can expect from CVN and what CVN expects from them.'),
  (3, 'Add portal steps and approved links', 'Their login, workstation, and only links the Owner has confirmed.'),
  (4, 'Add policies and agreements', 'Confidentiality, conduct, pay or pricing terms, and which agreement they sign.'),
  (5, 'Brand it', 'CVN colors, the handshake coin logo and page layout.'),
  (6, 'Owner review and approval', 'The Owner reads it from start to finish and approves it.'),
  (7, 'Share it in the portal', 'Add it to the Google desk so the group can open it.')) v(n, title, detail)
on conflict (list, section, title) do nothing;

insert into public.check_items (list, section, title, detail, cadence, position, created_by)
select 'marketing', section, title, detail, cadence, position, null from (values
  ('Every day', 'Answer comments, messages and reviews', 'Check every live platform on the master list.', 'daily', 1),
  ('Every day', 'Check that scheduled posts went out', 'Repost anything that failed.', 'daily', 2),
  ('Every week', 'Schedule next week''s posts', 'Use each platform''s built-in scheduler where it has one.', 'weekly', 11),
  ('Every week', 'Record reach, clicks and new followers', 'One row per platform in the tracking sheet.', 'weekly', 12),
  ('Every week', 'Record leads and where they came from', 'Website inbox, referral codes, calls and messages.', 'weekly', 13),
  ('Every week', 'Pick the best and the weakest post', 'Write one line on why each one worked or did not.', 'weekly', 14),
  ('Every week', 'Check ad spend against results', 'Pause any ad that is spending without leads or sales.', 'weekly', 15),
  ('Every month', 'Write the monthly marketing report', 'Results by brand, what changed and what to do next.', 'monthly', 21),
  ('Every month', 'Compare against last month', 'Reach, leads, sales and cost per lead.', 'monthly', 22),
  ('Every month', 'Review website traffic and top pages', 'Note where visitors come from and where they leave.', 'monthly', 23),
  ('Every month', 'Check two competitors', 'What they posted, offered and charged.', 'monthly', 24),
  ('Every month', 'Update the platform master list', 'New platforms, closed accounts and scheduler changes.', 'monthly', 25),
  ('Every month', 'Send budget numbers to Financial Literacy', 'Ad spend and tool costs for the FCD.', 'monthly', 26),
  ('Setup', 'Claim every platform account under CVN''s email', 'Turn on two-step sign-in for each one.', 'once', 31),
  ('Setup', 'Test every built-in scheduler', 'Schedule one test post, then check it off on the master list.', 'once', 32),
  ('Setup', 'Agree on goals for each brand', 'One main number to grow for each brand.', 'once', 33),
  ('Setup', 'Create the tracking sheet', 'Platform, date, reach, clicks, leads, sales and spend.', 'once', 34)
) v(section, title, detail, cadence, position)
on conflict (list, section, title) do nothing;

-- 2. Typing Room -----------------------------------------------------------------------------
create table if not exists public.typing_platforms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 80),
  url text not null check (url ~* '^https://'),
  best_for text, cost text, certificate text, notes text,
  position int not null default 100,
  active boolean not null default true
);
insert into public.typing_platforms (name, url, best_for, cost, certificate, notes, position) values
  ('Typing.com', 'https://www.typing.com', 'Lessons plus 1, 3 and 5 minute tests', 'Free with ads', 'free, open Tests and choose Print Certificate', 'Add your first and last name in account settings first.', 1),
  ('TypingClub', 'https://www.typingclub.com', 'Step-by-step course for beginners', 'Free with ads', null, null, 2),
  ('FreeTypingGame.net', 'https://www.freetypinggame.net/free-typing-test.asp', 'Quick test', 'Free', 'free, print it or save it as a PDF', null, 3),
  ('JobCannon', 'https://jobcannon.io/typing-certificate', 'A certificate clients can check by link', 'Free', 'free, with an ID anyone can check', null, 4),
  ('Ratatype', 'https://www.ratatype.com', 'Practice lessons', 'Practice is free', null, 'Its certificate costs money. You do not need to buy it.', 5),
  ('TypeRacer', 'https://play.typeracer.com', 'Practice races with the team', 'Free', null, null, 6)
on conflict (name) do nothing;

create table if not exists public.typing_accounts (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  platform_id uuid not null references public.typing_platforms (id) on delete cascade,
  username text not null check (length(trim(username)) between 1 and 120),
  created_at timestamptz not null default now(),
  primary key (user_id, platform_id)
);
create table if not exists public.typing_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  wpm int not null check (wpm between 0 and 250),
  accuracy int not null check (accuracy between 0 and 100),
  seconds int not null check (seconds between 5 and 600),
  created_at timestamptz not null default now()
);
create index if not exists typing_results_user on public.typing_results (user_id, created_at desc);
create table if not exists public.typing_certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  platform_id uuid references public.typing_platforms (id) on delete set null,
  wpm int not null check (wpm between 1 and 250),
  accuracy int not null check (accuracy between 1 and 100),
  taken_on date not null check (taken_on >= date '2020-01-01'),
  file_path text not null,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'returned')),
  review_note text check (review_note is null or length(review_note) <= 500),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- The desk reviews everyone; a supervisor reviews their own Residents. Nobody but a master reviews their own.
create or replace function public.typing_can_review(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.cvn_is_master() or (p_user <> auth.uid() and (public.cvn_is_desk() or
    (public.cafe_team() and exists (select 1 from public.profiles where id = p_user and supervisor_id = auth.uid()))));
$$;
alter table public.typing_platforms enable row level security;
alter table public.typing_accounts enable row level security;
alter table public.typing_results enable row level security;
alter table public.typing_certificates enable row level security;
drop policy if exists typing_platforms_read on public.typing_platforms;
create policy typing_platforms_read on public.typing_platforms for select to authenticated using (public.cafe_team());
drop policy if exists typing_platforms_desk on public.typing_platforms;
create policy typing_platforms_desk on public.typing_platforms for all to authenticated using (public.cvn_is_desk()) with check (public.cvn_is_desk());
drop policy if exists typing_accounts_own on public.typing_accounts;
create policy typing_accounts_own on public.typing_accounts for all to authenticated
  using (user_id = auth.uid() and public.cafe_team()) with check (user_id = auth.uid() and public.cafe_team());
drop policy if exists typing_accounts_review on public.typing_accounts;
create policy typing_accounts_review on public.typing_accounts for select to authenticated using (public.typing_can_review(user_id));
drop policy if exists typing_results_read on public.typing_results;
create policy typing_results_read on public.typing_results for select to authenticated using (user_id = auth.uid() or public.typing_can_review(user_id));
drop policy if exists typing_results_add on public.typing_results;
create policy typing_results_add on public.typing_results for insert to authenticated with check (user_id = auth.uid() and public.cafe_team());
drop policy if exists typing_certificates_read on public.typing_certificates;
create policy typing_certificates_read on public.typing_certificates for select to authenticated using (user_id = auth.uid() or public.typing_can_review(user_id));
drop policy if exists typing_certificates_add on public.typing_certificates;
create policy typing_certificates_add on public.typing_certificates for insert to authenticated with check (
  user_id = auth.uid() and public.cafe_team() and status = 'submitted' and reviewed_by is null and file_path like 'typing/' || auth.uid()::text || '/%');

create or replace function public.typing_certificate_new()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text; sup uuid; line text;
begin
  select coalesce(professional_name, email), supervisor_id into who, sup from public.profiles where id = new.user_id;
  line := new.wpm || ' words a minute, ' || new.accuracy || '% accuracy';
  perform public.cvn_notify(array['owner', 'admin_assistant'], 'typing', '⌨️ ' || who || ' turned in a typing certificate', line, '/typing#review');
  insert into public.notifications (user_id, kind, title, body, link)
  select id, 'typing', '⌨️ ' || who || ' turned in a typing certificate', line, '/typing#review' from public.profiles
  where id = sup and account_type not in ('owner', 'admin_assistant');
  return new;
end $$;
drop trigger if exists typing_certificate_new on public.typing_certificates;
create trigger typing_certificate_new after insert on public.typing_certificates for each row execute function public.typing_certificate_new();

create or replace function public.typing_review(p_id uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare c public.typing_certificates;
begin
  select * into c from public.typing_certificates where id = p_id;
  if c.id is null or not public.typing_can_review(c.user_id) then raise exception 'Not allowed'; end if;
  if p_status not in ('approved', 'returned') then raise exception 'Unknown status'; end if;
  update public.typing_certificates set status = p_status, review_note = nullif(left(trim(p_note), 500), ''), reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  insert into public.notifications (user_id, kind, title, body, link)
  values (c.user_id, 'typing', case when p_status = 'approved' then '✅ Your typing certificate is approved' else 'Your typing certificate needs another look' end, nullif(left(trim(p_note), 500), ''), '/typing#certificates');
end $$;
-- What the reviewer sees.
create or replace function public.typing_queue()
returns table (id uuid, user_id uuid, name text, member_id text, platform text, username text, wpm int, accuracy int, taken_on date, file_path text, status text, review_note text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.user_id, coalesce(p.professional_name, p.email), p.member_id, t.name, a.username, c.wpm, c.accuracy, c.taken_on, c.file_path, c.status, c.review_note, c.created_at
  from public.typing_certificates c join public.profiles p on p.id = c.user_id
  left join public.typing_platforms t on t.id = c.platform_id
  left join public.typing_accounts a on a.user_id = c.user_id and a.platform_id = c.platform_id
  where public.typing_can_review(c.user_id)
  order by c.status = 'submitted' desc, c.created_at desc limit 200;
$$;

-- Certificates live in the private bucket under typing/<member id>/.
create or replace function public.cvn_file_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(p_name, '/');
begin
  if array_length(parts, 1) < 3 or parts[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  if public.cvn_is_master() then return true; end if;
  if parts[1] = 'meet' then return public.meet_can_join(parts[2]::uuid); end if;
  if parts[1] = 'chat' then return public.chat_is_member(parts[2]::uuid); end if;
  if parts[1] = 'typing' then return (parts[2]::uuid = auth.uid() and public.cafe_team()) or public.typing_can_review(parts[2]::uuid); end if;
  return false;
end $$;

-- 3. Claude desk -----------------------------------------------------------------------------
-- Conversations are private to the person who wrote them.
create table if not exists public.claude_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default 'New conversation' check (length(title) between 1 and 120),
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array' and pg_column_size(messages) < 900000),
  updated_at timestamptz not null default now()
);
create index if not exists claude_chats_user on public.claude_chats (user_id, updated_at desc);
alter table public.claude_chats enable row level security;
drop policy if exists claude_chats_own on public.claude_chats;
create policy claude_chats_own on public.claude_chats for all to authenticated
  using (user_id = auth.uid() and public.cafe_team()) with check (user_id = auth.uid() and public.cafe_team());

create table if not exists public.claude_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  messages int not null default 0,
  primary key (user_id, day)
);
alter table public.claude_usage enable row level security;
drop policy if exists claude_usage_read on public.claude_usage;
create policy claude_usage_read on public.claude_usage for select to authenticated using (user_id = auth.uid() or public.cvn_is_desk());
insert into public.cvn_settings (key, value) values ('claude', jsonb_build_object('daily_per_person', 30, 'daily_firm', 200)) on conflict (key) do nothing;

-- Counts one message, and stops at the daily limits so the bill stays predictable. Returns what the person has left today.
create or replace function public.claude_take()
returns int language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'America/Chicago')::date; mine int; firm int; s jsonb; lim int; flim int;
begin
  if not public.cafe_team() then raise exception 'Not allowed'; end if;
  select value into s from public.cvn_settings where key = 'claude';
  lim := coalesce(nullif(s ->> 'daily_per_person', '')::int, 30); flim := coalesce(nullif(s ->> 'daily_firm', '')::int, 200);
  perform pg_advisory_xact_lock(hashtext('claude_take'));
  select coalesce(sum(messages), 0) into firm from public.claude_usage where day = d;
  if firm >= flim then raise exception 'The firm has reached today''s Claude limit. It opens again tomorrow.'; end if;
  select messages into mine from public.claude_usage where user_id = auth.uid() and day = d;
  if coalesce(mine, 0) >= lim then raise exception 'You have reached today''s Claude limit. It opens again tomorrow.'; end if;
  insert into public.claude_usage (user_id, day, messages) values (auth.uid(), d, 1)
  on conflict (user_id, day) do update set messages = public.claude_usage.messages + 1 returning messages into mine;
  return lim - mine;
end $$;

-- 4. Permissions -----------------------------------------------------------------------------
revoke all on public.check_items, public.check_ticks, public.typing_platforms, public.typing_accounts, public.typing_results, public.typing_certificates, public.claude_chats, public.claude_usage from anon, authenticated;
grant select, insert, update, delete on public.check_items, public.typing_platforms, public.typing_accounts, public.claude_chats to authenticated;
grant select on public.check_ticks, public.claude_usage to authenticated;
grant select, insert on public.typing_results, public.typing_certificates to authenticated;
do $$ declare f text; begin
  foreach f in array array['check_period(text)', 'check_can(text)', 'check_list(text)', 'check_set(uuid, boolean)', 'typing_can_review(uuid)', 'typing_review(uuid, text, text)', 'typing_queue()', 'claude_take()', 'cvn_file_ok(text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['check_items', 'typing_platforms', 'typing_certificates'] loop
    execute format('drop trigger if exists zz_audit on public.%I', f);
    execute format('create trigger zz_audit after insert or update or delete on public.%I for each row execute function public.cvn_audit_row()', f);
  end loop;
end $$;
revoke execute on function public.typing_certificate_new() from public, anon, authenticated;
update public.cvn_integrations set status = 'waiting', notes = 'The Claude desk is built. It turns on when ANTHROPIC_API_KEY is added in Vercel.' where name = 'Claude API';
