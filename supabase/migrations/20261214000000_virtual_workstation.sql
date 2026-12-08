-- Virtual Workstation (design layer for the back office). Adds new tables only; nothing existing changes.
--   workstation_layouts : each person's dual-screen layout, windows, wallpaper (only they can read or write it)
--   shared_platform_logins : back-office platform logins, written by the Owner only, shown in every workstation (encrypted)
--   owner_tasks         : the Owner Master Checklist (masters only)

create table if not exists public.workstation_layouts (
  user_id uuid primary key references public.profiles (id) on delete cascade default auth.uid(),
  layout jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.workstation_layouts enable row level security;
drop policy if exists "ws layout self" on public.workstation_layouts;
create policy "ws layout self" on public.workstation_layouts for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Who gets a Virtual Workstation: approved Residents, the firm team and leadership. Not Neighbors, Job Seekers or Kinfolks.
create or replace function public.cvn_has_workstation(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and status = 'approved'
    and (is_master or account_type in ('resident', 'owner', 'part_owner', 'admin', 'admin_assistant', 'c_suite', 'board', 'mentor', 'supervisor')));
$$;

-- Back-office platform logins. One login per platform, written and updated by the Owner (and masters) only.
-- Every workstation sees the same login, so an Owner update reaches everyone at once.
-- Stored ENCRYPTED by the website (key in the CVN_VAULT_KEY environment variable).
create table if not exists public.shared_platform_logins (
  platform text primary key,
  secret text not null,
  updated_by uuid references public.profiles (id) default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.shared_platform_logins enable row level security;
drop policy if exists "vault read workstation" on public.shared_platform_logins;
create policy "vault read workstation" on public.shared_platform_logins for select using (public.cvn_has_workstation());
drop policy if exists "vault write masters" on public.shared_platform_logins;
create policy "vault write masters" on public.shared_platform_logins for all
  using (public.cvn_is_master()) with check (public.cvn_is_master());

create table if not exists public.owner_tasks (
  id uuid primary key default gen_random_uuid(),
  position int not null default 0,
  category text not null default 'General',
  title text not null,
  details text,
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'waiting', 'done')),
  due_date date,
  done boolean not null default false,
  source text,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.owner_tasks enable row level security;
drop policy if exists "owner tasks masters" on public.owner_tasks;
create policy "owner tasks masters" on public.owner_tasks for all
  using (public.cvn_is_master()) with check (public.cvn_is_master());

-- First load of the Owner Master Checklist (runs once: skipped when the checklist already has tasks).
insert into public.owner_tasks (position, category, title, details, priority, status, source)
select v.* from (values
  (1, 'Finance & Payroll', 'Pay Anthony for his voiceovers', 'For "Letting Go of What I Was Taught," Minister Mcneece''s album', 'high', 'not_started', 'Typed list'),
  (2, 'Finance & Payroll', 'Organize billable hours and units', null, 'high', 'not_started', 'Typed list'),
  (3, 'Finance & Payroll', 'Organize payroll', null, 'high', 'not_started', 'Typed list'),
  (4, 'Finance & Payroll', 'Budget and expenses', 'Keep in the FCD', 'medium', 'not_started', 'Notes photo'),
  (5, 'Finance & Payroll', 'Discuss financial forecast with Follow Hotshot', null, 'high', 'not_started', 'Typed list'),
  (6, 'Client Builds', 'Finish rebuilding Follow Hotshot''s website', null, 'high', 'in_progress', 'Typed list'),
  (7, 'Client Builds', 'Finish developing the Oluchi Performing Arts website', null, 'high', 'in_progress', 'Typed list'),
  (8, 'Client Builds', 'Finish packaging Doctor Herby', null, 'high', 'in_progress', 'Typed list'),
  (9, 'CVN Brands', 'Organize Public Brands', null, 'high', 'not_started', 'Typed list'),
  (10, 'CVN Brands', 'Finish developing Fly Weird and Fly Wired Universe', null, 'high', 'in_progress', 'Typed list'),
  (11, 'CVN Brands', 'Sort brands from notes into Public Brands', 'HowWeCutUp.com, Ghost My Book (current), Another Show Room (comedy), PlugsXScholars, The Human Billboard', 'medium', 'not_started', 'Notes photo'),
  (12, 'CVN Brands', 'Research AT&T wholesale (selling on their behalf)', 'Go deeper on commission options', 'high', 'not_started', 'Typed list'),
  (13, 'CVN Brands', 'Organize assets', null, 'medium', 'not_started', 'Notes photo'),
  (14, 'CVN Brands', 'Generational wealth plan', null, 'medium', 'not_started', 'Notes photo'),
  (15, 'CVN Brands', 'Buy inventory from storage units', null, 'medium', 'not_started', 'Notes photo'),
  (16, 'A Box of Businesses', 'Add recession-proof options with life insurance policies inside each ABoB business', 'Buyers get a business plus a policy or income option that keeps funds rotating inside the business', 'high', 'not_started', 'Typed list'),
  (17, 'A Box of Businesses', 'Add investor types to the ABoB checklist', 'Equity investors, patient capital, long-term equity holding, legacy ownership, shareholders, funders, angel investors', 'medium', 'not_started', 'Notes photo'),
  (18, 'CleanerWorldEco', 'Create the CleanerWorldEco development plan', 'Master plan that covers the CleanerWorldEco tasks below', 'high', 'not_started', 'Typed list'),
  (19, 'CleanerWorldEco', 'Launch the brand with cleaning encouragement signs', 'Public restrooms, yards, highway signs, banners. Sell them to parents to help teach kids to clean up after themselves', 'high', 'not_started', 'Typed list'),
  (20, 'CleanerWorldEco', 'Plan 24/7 small warehouses', 'Staff use codes to pick up cleaning supplies and equipment', 'high', 'not_started', 'Typed list'),
  (21, 'CleanerWorldEco', 'Build training portal videos', 'Teach cleaners to clean faster while keeping quality', 'high', 'not_started', 'Typed list'),
  (22, 'CleanerWorldEco', 'Build the cleaner application app', 'So future cleaners can apply', 'high', 'not_started', 'Typed list'),
  (23, 'CleanerWorldEco', 'Plan citywide training events', 'Help cleaners gain more jobs', 'high', 'not_started', 'Typed list'),
  (24, 'CleanerWorldEco', 'Build the franchise path for cleaners', 'Cleaners grow into their own franchises with their own company websites and backend', 'high', 'not_started', 'Typed list'),
  (25, 'Job Seekers', 'Apply to jobs for job seeker Gabriella', null, 'high', 'in_progress', 'Typed list'),
  (26, 'Job Seekers', 'Get Gabriella to create her digital key', 'Her key to her own home portal', 'high', 'not_started', 'Typed list'),
  (27, 'Job Seekers', 'Put the Job Seeker pricing and program overview on the website', 'Free option plus paid pricing sheet (Google Doc). Add it to the job seeker section so they can review and download it', 'high', 'not_started', 'Typed list'),
  (28, 'Portal & Website', 'Update website terminology to digital keys', 'Every user gets a digital key to their own home portal', 'high', 'not_started', 'Typed list'),
  (29, 'Portal & Website', 'Create email signature', null, 'medium', 'not_started', 'Notes photo'),
  (30, 'Portal & Website', 'App for hire', null, 'medium', 'not_started', 'Notes photo'),
  (31, 'Marketing & Ads', 'Set up Minister Mcneece as Brand Ambassador', null, 'medium', 'not_started', 'Notes photo'),
  (32, 'Marketing & Ads', 'Affiliate marketing with an influencer', null, 'medium', 'not_started', 'Notes photo'),
  (33, 'Marketing & Ads', 'CVN voiceover with Nicolas', null, 'medium', 'not_started', 'Notes photo'),
  (34, 'Marketing & Ads', 'SoundCloud training', null, 'medium', 'not_started', 'Notes photo'),
  (35, 'Marketing & Ads', 'Hulu Ad Manager (self-serve)', null, 'medium', 'not_started', 'Notes photo'),
  (36, 'Marketing & Ads', 'Snapchat Ads Manager', null, 'medium', 'not_started', 'Notes photo'),
  (37, 'Marketing & Ads', 'Ad creation tool from notes (posts.io?)', 'Handwriting unclear, confirm the name', 'medium', 'not_started', 'Notes photo'),
  (38, 'Marketing & Ads', 'Affiliate marketing / live broadcast margin note', 'Handwriting unclear, confirm', 'low', 'not_started', 'Notes photo'),
  (39, 'Legal & Trademarks', 'State trademark', null, 'medium', 'not_started', 'Notes photo'),
  (40, 'Legal & Trademarks', 'Global trademark', null, 'medium', 'not_started', 'Notes photo'),
  (41, 'Legal & Trademarks', 'Confirm business name and addresses', 'ConVo Neighborhood. First address: 9704 Beauchamp Square, Austin TX 78729', 'medium', 'not_started', 'Notes photo'),
  (42, 'Funding & Grants', 'Charitable trust or donation setup to raise money', null, 'medium', 'not_started', 'Notes photo'),
  (43, 'Funding & Grants', 'InstantNonprofit.com', null, 'medium', 'not_started', 'Notes photo'),
  (44, 'Funding & Grants', 'Grants.gov', null, 'medium', 'not_started', 'Notes photo'),
  (45, 'Funding & Grants', 'U.S. Chamber of Commerce', null, 'medium', 'not_started', 'Notes photo'),
  (46, 'Funding & Grants', 'National Black Chamber of Commerce', null, 'medium', 'not_started', 'Notes photo'),
  (47, 'Funding & Grants', 'austinbbc.org', 'Confirm the web address', 'medium', 'not_started', 'Notes photo'),
  (48, 'Funding & Grants', 'smallbusiness.chron.com', null, 'medium', 'not_started', 'Notes photo'),
  (49, 'Funding & Grants', 'CorpNet: tools to fix your business', null, 'medium', 'not_started', 'Notes photo'),
  (50, 'Funding & Grants', 'Buy an organ with arts grant funding', 'Apply through the arts grants listed below', 'medium', 'not_started', 'Notes photo'),
  (51, 'Funding & Grants', 'Academy of American Poets', 'Arts grant', 'medium', 'not_started', 'Notes photo'),
  (52, 'Funding & Grants', 'Artadia', 'Arts grant', 'medium', 'not_started', 'Notes photo'),
  (53, 'Funding & Grants', 'Creative Capital', 'Arts grant', 'medium', 'not_started', 'Notes photo'),
  (54, 'Funding & Grants', 'Foundation for Contemporary Arts', 'Arts grant', 'medium', 'not_started', 'Notes photo'),
  (55, 'Funding & Grants', 'MAP Fund', 'Arts grant', 'medium', 'not_started', 'Notes photo'),
  (56, 'Funding & Grants', 'National YoungArts Foundation', 'Arts grant', 'medium', 'not_started', 'Notes photo'),
  (57, 'Funding & Grants', 'United States Artists', 'Arts grant', 'medium', 'not_started', 'Notes photo'),
  (58, 'Manufacturing & Vending', 'Vending blueprints research', null, 'medium', 'not_started', 'Notes photo'),
  (59, 'Manufacturing & Vending', 'Vending architecture', null, 'medium', 'not_started', 'Notes photo'),
  (60, 'Manufacturing & Vending', 'Business kiosks like vending machines', 'People can apply for jobs at the kiosk', 'medium', 'not_started', 'Notes photo'),
  (61, 'Manufacturing & Vending', 'Bambu Lab plus assembly line factory', 'Toy and product factory: action figures and regular toys. List it in A Box of Businesses', 'medium', 'not_started', 'Notes photo'),
  (62, 'New Ventures', 'Create BetaBrothas.com', 'Society of Black men around the world in the tech industry. "Brotha to Brotha, we learn from each other."', 'medium', 'not_started', 'Notes photo'),
  (63, 'Personal & Career', '#217 Lawrence: passport and travel', null, 'medium', 'not_started', 'Notes photo'),
  (64, 'Personal & Career', 'Get Social Security card', null, 'high', 'not_started', 'Notes photo'),
  (65, 'Personal & Career', 'Get birth certificate', null, 'high', 'not_started', 'Notes photo'),
  (66, 'Personal & Career', 'Texas ID', null, 'medium', 'not_started', 'Notes photo'),
  (67, 'Personal & Career', 'New passport', null, 'high', 'not_started', 'Notes photo'),
  (68, 'Personal & Career', 'TABC license and permit', null, 'medium', 'not_started', 'Notes photo'),
  (69, 'Personal & Career', 'Driver''s license', null, 'medium', 'not_started', 'Notes photo'),
  (70, 'Personal & Career', 'Credit item from notes ("Credit Back"?)', 'Handwriting unclear, confirm', 'medium', 'not_started', 'Notes photo'),
  (71, 'Personal & Career', 'Career research: alis.alberta.ca', null, 'low', 'not_started', 'Notes photo'),
  (72, 'Personal & Career', 'Collagist artists and collagist creators', null, 'low', 'not_started', 'Notes photo')
) as v(position, category, title, details, priority, status, source)
where not exists (select 1 from public.owner_tasks);
