-- Mentor is not a role on the CVN career ladder. This retires the Mentor account type and the
-- "mentor" wording people see; supervisors do the grading, sign-offs and check-ins.
-- Table and column names (mentor_id, mentorships, mentor_note) stay as they are, so nothing breaks.
-- Safe to run more than once.
begin;

-- Mentor accounts become Supervisors; Kinfolk "mentor" cards become Partners.
update public.profiles set account_type = 'supervisor' where account_type = 'mentor';
update public.kinfolk_profiles set partner_type = 'partner' where partner_type = 'mentor';

-- SE Training Hub chapter 8.
update public.se_chapters set title = 'The Leader Returns', skill = 'Guiding the next SE' where num = 8;

-- Onboarding test wording (grading uses option positions, so answer keys are unaffected).
update public.onboarding_items set
  prompt = replace(replace(replace(prompt, 'partners, mentors and brand ambassadors', 'partners and brand ambassadors'),
    'tell your mentor who you are', 'tell your supervisor who you are'), 'graded by your supervisor or mentor', 'graded by your supervisor'),
  help = replace(replace(replace(help, 'partners, mentors and brand ambassadors', 'partners and brand ambassadors'),
    'tell your mentor who you are', 'tell your supervisor who you are'), 'graded by your supervisor or mentor', 'graded by your supervisor'),
  options = replace(options::text, 'A partner, mentor or brand ambassador', 'A partner or brand ambassador')::jsonb
where prompt ilike '%mentor%' or help ilike '%mentor%' or options::text ilike '%mentor%';
update public.onboarding_tests set description = replace(replace(description, 'partners, mentors and brand ambassadors', 'partners and brand ambassadors'),
    'graded by your supervisor or mentor', 'graded by your supervisor')
where description ilike '%mentor%';
update public.onboarding_stages set description = replace(description, 'partners, mentors and brand ambassadors', 'partners and brand ambassadors')
where description ilike '%mentor%';

-- Messages and notifications written by the database functions. Only quoted text changes.
do $$
declare
  f record;
  def text;
  newdef text;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prosrc ilike '%mentor%'
  loop
    def := pg_get_functiondef(f.oid);
    newdef := def;
    newdef := replace(newdef, 'waiting for your mentor to grade it', 'waiting for your supervisor to grade it');
    newdef := replace(newdef, 'Please meet with your mentor before', 'Please meet with your supervisor before');
    newdef := replace(newdef, 'Only the desk can pair mentors', 'Only the desk can make pairings');
    newdef := replace(newdef, '''Your mentor is ''', '''You are paired with ''');
    newdef := replace(newdef, '(no mentor yet)', '(no supervisor yet)');
    newdef := replace(newdef, 'work with your mentor this week', 'work with your supervisor this week');
    newdef := replace(newdef, 'Book time with your mentor and use the Claude mentor', 'Book time with your supervisor and use the Claude coach');
    newdef := replace(newdef, 'Talk to your mentor about', 'Talk to your supervisor about');
    newdef := replace(newdef, '''Mentor alert · ''', '''Supervisor alert · ''');
    newdef := replace(newdef, '''Mentor Handles''', '''Supervisor Handles''');
    newdef := replace(newdef, 'Your mentor replied to your check-in', 'Your supervisor replied to your check-in');
    if newdef <> def then execute newdef; end if;
  end loop;
end $$;

commit;
