create extension if not exists pg_cron;
create extension if not exists pg_net;
-- Runs the referral-sync Edge Function every hour (it does nothing until the STRIPE_REFERRAL_KEY secret is added).
-- The key below is the project's public anon key, which only lets the call through the function gateway.
select cron.unschedule('referral_sync_hourly') where exists (select 1 from cron.job where jobname = 'referral_sync_hourly');
select cron.schedule('referral_sync_hourly', '17 * * * *', $$
  select net.http_post(
    url := 'https://kdctghthbbdcnbvkdzdp.supabase.co/functions/v1/referral-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtkY3RnaHRoYmJkY25idmtkemRwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5ODM0MDIsImV4cCI6MjExMTU1OTQwMn0.gOUMbFNBkpnLsJhuZR-qgj9IoQK9ieTs1O3wGhbVrnc'),
    body := '{}'::jsonb)
$$);
