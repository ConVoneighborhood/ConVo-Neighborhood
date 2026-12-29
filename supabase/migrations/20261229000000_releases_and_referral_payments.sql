-- 1) Release feed and catalog for the member portals. The desk edits it; members read what is switched on.
create table if not exists public.cvn_releases (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (length(name) between 1 and 120),
  kind text not null default 'Brand' check (length(kind) <= 60),
  blurb text not null default '' check (length(blurb) <= 400),
  status text not null default 'planned' check (status in ('planned', 'dated', 'open')),
  release_date date,
  url text check (url is null or url ~* '^(https://|/)'),
  image_url text check (image_url is null or image_url ~* '^(https://|/)'),
  position int not null default 100,
  visible boolean not null default true,
  updated_at timestamptz not null default now(),
  check (status <> 'dated' or release_date is not null)
);
alter table public.cvn_releases enable row level security;
drop policy if exists cvn_releases_read on public.cvn_releases;
create policy cvn_releases_read on public.cvn_releases for select to authenticated
  using (public.cvn_is_desk() or (visible and exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'approved')));
drop policy if exists cvn_releases_desk on public.cvn_releases;
create policy cvn_releases_desk on public.cvn_releases for all to authenticated
  using (public.cvn_is_desk()) with check (public.cvn_is_desk());
drop trigger if exists zz_audit on public.cvn_releases;
create trigger zz_audit after insert or update or delete on public.cvn_releases for each row execute function public.cvn_audit_row();

insert into public.cvn_releases (id, name, kind, blurb, status, release_date, url, image_url, position, visible) values
 ('portal', 'Neighborhood accounts', 'Portal', 'Your own way into the digital neighborhood: projects, messages, meetings and self-help tools.', 'dated', '2027-01-10', '/register', 'https://convoneighborhood.com/images/side/digital-key.webp', 10, true),
 ('print', 'Print Design + Branding', 'Service', 'Cards, flyers, brochures, signs and shirts, designed and ready for the printer.', 'dated', '2027-01-10', '/services/print/', 'https://convoneighborhood.com/images/services/print.webp', 20, true),
 ('insurance', 'Insurance + Income Options', 'Service', 'Learn about coverage and ways to earn, and meet licensed professionals who can help.', 'dated', '2027-01-10', '/insurance/', 'https://convoneighborhood.com/images/cvn-coin-256.png', 30, true),
 ('broker', 'Hire a Financial Broker', 'Service', 'An introduction to a financial broker, with help showing up ready.', 'dated', '2027-01-10', '/coming-soon/#broker', 'https://convoneighborhood.com/images/services/broker.webp', 40, true),
 ('tpotpc', 'TPOTPC', 'Ministry', 'A peaceful place for every faith, culture and belief, including none.', 'dated', '2027-01-10', '/tpotpc/', 'https://convoneighborhood.com/images/cvn-coin-256.png', 50, true),
 ('abob', 'A Box of Businesses', 'Brand', 'Business opportunities, company profiles and tools to grow, all in one box.', 'dated', '2027-01-31', '/invest/', 'https://convoneighborhood.com/images/a-box-of-businesses-logo.webp', 60, true),
 ('another-showroom', 'Another Showroom', 'Brand', 'A live showcase channel for products, services and businesses.', 'dated', '2027-03-01', 'https://anothershowroom.com/', 'https://convoneighborhood.com/images/another-showroom-logo.webp', 70, true),
 ('ghostmybook', 'GhostMyBook', 'Brand', 'Writing and publishing: your story, your voice, a finished book.', 'planned', null, 'https://ghostmybook.vercel.app/', 'https://convoneighborhood.com/images/work/ghostmybook.webp', 110, true),
 ('print-on-a-budget', 'Print on a Budget', 'Brand', 'Custom apparel with the shirt up front.', 'planned', null, 'https://printonabudget.com/', 'https://convoneighborhood.com/images/work/print-on-a-budget.webp', 120, true),
 ('stacks-of-wealth', 'Stacks of Wealth', 'Brand', 'Financial literacy for people building from where they are.', 'planned', null, 'https://stacksofwealth.com/', 'https://convoneighborhood.com/images/work/stacks-of-wealth.webp', 130, true),
 ('human-dialect', 'Human Dialect', 'Brand', 'A world dictionary and language project.', 'planned', null, 'https://human-dialect.vercel.app/', 'https://convoneighborhood.com/images/work/human-dialect.webp', 140, true),
 ('doctor-herby', 'Doctor Herby', 'Brand', 'Herbal wellness in botanical green and gold.', 'planned', null, 'https://doctor-herby-website.vercel.app/', 'https://convoneighborhood.com/images/work/doctor-herby.webp', 150, true),
 ('fly-weird', 'Fly Weird', 'Brand', 'Fashion and events for people who never blended in.', 'planned', null, 'https://fly-weird.vercel.app/', 'https://convoneighborhood.com/images/work/fly-weird.webp', 160, true),
 ('this-shirt-breaks', 'This Shirt Breaks Generational Curses', 'Brand', 'Cause apparel: a shirt with a job to do.', 'planned', null, 'https://this-shirt-breaks.vercel.app/', 'https://convoneighborhood.com/images/work/this-shirt-breaks.webp', 170, true),
 ('rbs-music-firm', 'RBS Music Firm', 'Brand', 'Music, artists and jingles.', 'planned', null, 'https://rbsmusicfirm.org/', 'https://convoneighborhood.com/images/work/rbs-music-firm.webp', 180, true),
 ('cleanerworld', 'CleanerWorld', 'Brand', 'A cleaning service with a green world for a logo.', 'planned', null, 'https://cleanerworldeco.com/', 'https://convoneighborhood.com/images/work/cleanerworld.webp', 190, true),
 ('picsomething', 'Picsomething', 'Brand', 'Photo, film and music studio.', 'planned', null, 'https://picsomething.com/', 'https://convoneighborhood.com/images/work/picsomething.webp', 200, true),
 ('plugsxscholars', 'PlugsxScholars', 'Brand', '', 'planned', null, null, null, 300, false),
 ('fly-weird-universe', 'Fly Weird Universe', 'Brand', '', 'planned', null, null, null, 310, false),
 ('good-sosa', 'Good Sosa Exquisite Luxuries', 'Brand', '', 'planned', null, null, null, 320, false),
 ('real-black-society', 'Real Black Society', 'Brand', '', 'planned', null, null, null, 330, false),
 ('frost-kixxx', 'Frost Kixxx', 'Brand', '', 'planned', null, null, null, 340, false)
on conflict (id) do nothing;

-- 2) Portal invoices: when an invoice is marked paid, credit the code that brought that client.
--    The code comes from their sign-up, or from the waiting list entry with the same email.
create or replace function public.referral_code_for_client(p_client uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from (
    select c.id, 1 as o, e.created_at from public.referral_events e join public.referral_codes c on c.id = e.code_id
      left join public.profiles p on p.id = p_client
      where e.kind = 'signup' and (e.user_id = p_client or lower(e.customer_email) = lower(p.email)) and c.status = 'active' and c.user_id <> p_client
    union all
    select c.id, 2, w.created_at from public.cvn_waitlist w join public.profiles p on lower(p.email) = lower(w.email) and p.id = p_client
      join public.referral_codes c on c.code = lower(trim(w.ref)) where c.status = 'active' and c.user_id <> p_client
  ) x order by o, created_at limit 1
$$;
revoke execute on function public.referral_code_for_client(uuid) from public, anon, authenticated;

create or replace function public.referral_on_invoice()
returns trigger language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status is distinct from 'paid') and new.currency = 'USD' and new.amount > 0 then
    cid := public.referral_code_for_client(new.client_id);
    if cid is not null then
      insert into public.referral_events (code_id, kind, user_id, customer_name, description, amount_cents, external_ref, note)
      select cid, 'purchase', new.client_id, p.professional_name, 'Invoice ' || new.number, round(new.amount * 100), 'invoice:' || new.id, 'Recorded automatically from a paid portal invoice'
      from public.profiles p where p.id = new.client_id
      on conflict do nothing;
      update public.referral_events set reward_status = 'pending' where external_ref = 'invoice:' || new.id and reward_status = 'void';
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'paid' and new.status <> 'paid' then
    update public.referral_events set reward_status = 'void' where external_ref = 'invoice:' || new.id and reward_status in ('pending', 'approved');
  end if;
  return null;
exception when others then
  raise warning 'referral_on_invoice: %', sqlerrm; return null; -- never block billing because of referral tracking
end $$;
revoke execute on function public.referral_on_invoice() from public, anon, authenticated;
drop trigger if exists zy_referral_on_invoice on public.invoices;
create trigger zy_referral_on_invoice after insert or update of status on public.invoices
  for each row execute function public.referral_on_invoice();

-- 3) Website forms sent with a code count as a lead. The code holder sees that a lead came in, not who it was.
create or replace function public.referral_on_site_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.referral_events (code_id, kind, description, external_ref)
  select c.id, 'lead', case new.kind when 'quote' then 'Quote request' when 'loyalty' then 'Loyalty registration' when 'job_seeker' then 'Job Seeker application'
      when 'career' then 'Career application' when 'waitlist' then 'Waiting list' when 'insurance' then 'Insurance interest' else 'Message' end, 'message:' || new.id
  from public.referral_codes c where c.code = lower(trim(new.ref)) and c.status = 'active' on conflict do nothing;
  return null;
exception when others then return null;
end $$;
revoke execute on function public.referral_on_site_message() from public, anon, authenticated;
drop trigger if exists zy_referral_on_site_message on public.cvn_site_messages;
create trigger zy_referral_on_site_message after insert on public.cvn_site_messages
  for each row when (new.ref is not null) execute function public.referral_on_site_message();
