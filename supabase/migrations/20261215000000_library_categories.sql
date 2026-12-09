-- Library: every book gets a category (shelf). Books → Library.
alter table public.books add column if not exists category text;
create index if not exists books_category_idx on public.books (category);
-- Software Keys and Control Keys (adult) are technology books.
update public.books set category = 'Technology & Software Engineering' where category is null and (lower(title) like 'software keys%' or lower(title) like 'control keys:%');
-- The CRMs/KPIs title starts 'This Life is a Background'.
update public.books set category = 'Business & Entrepreneurship' where category is null and lower(title) like 'this life is a background%';
update public.books set category = 'Children & Teens' where lower(title) in ('control keys kids: chromebook edition', 'control keys kids: linux edition', 'control keys kids: mac edition', 'control keys kids: windows edition', 'software keys kids: my first code', 'software keys teens: build your first app', 'what are you here to create? workbook for teens');
update public.books set category = 'Education & Training Textbooks' where lower(title) in ('full stack ready: software engineering training textbook', 'the branding blueprint: branding & commercial resident training textbook', 'backing for tractor trailer preparatory');
update public.books set category = 'Marketing & Sales' where lower(title) in ('10 steps to becoming a social media influencer', 'cold calling reimagined', 'direct selling, your way', 'email marketing that converts: how to build lists, write emails, and turn subscribers into customers', 'google’s the beyoncé of the internet: get your business seen, booked, and paid using google’s power', 'meta ads that convert', 'pintest power', 'sms marketing', 'social media growth that works', 'traffic arbitrage that converts: how to buy, sell, and monetize traffic for maximum profit', 'canva for business: how to design everything you need to run, market, and scale your business');
update public.books set category = 'Business & Entrepreneurship' where lower(title) in ('brand you into a business: how to build brands that work with or without you', 'creator’s empire: the holding company playbook', 'don’t quit your job — just plan', 'the global vendor directory: your complete, always-updated resource for every industry worldwide', 'the trucking business blueprint: how to start, scale, and profit in the trucking industry', 'software that sells');
update public.books set category = 'Leadership & Workplace' where lower(title) in ('don''t treat you staff members or contractors bad!', 'emotional intelligence in the work place: how to navigate coworkers, eliminate judgment, and work alongside any boss — even when people handle situations differently');
update public.books set category = 'Personal Finance & Wealth' where lower(title) in ('money in the machine', 'money under the mattress', 'real generational wealth at its finest', 'stacks of wealth');
update public.books set category = 'Real Estate' where lower(title) in ('hands-off real estate');
update public.books set category = 'Self-Help & Personal Development' where lower(title) in ('change your mindset to change your weather');
update public.books set category = 'Relationships & Family' where lower(title) in ('your real family is the family you choose', 'gold diggers', 'how to get da draws', 'how to murder a narcissist and get away with it');
update public.books set category = 'Mental Health & Psychology' where lower(title) in ('adhd', 'bipolarism', 'porn addiction is a psychological illness', 'psychological illness');
update public.books set category = 'Philosophy & Spirituality' where lower(title) in ('panpsychism');
-- Anything left (e.g. humandialect.com) waits for a person to choose.
update public.books set category = 'Needs a category' where category is null;
select 'RESULT:' || string_agg(category || '=' || n, ', ' order by category) from (select category, count(*) n from public.books group by category) x;
