-- Run manually after deploying sync-prices and creating project_url/sync_secret in Vault.
-- The private sync_secret must match the Edge Function's SYNC_SECRET, never a publishable key.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
do $$
begin
  if not exists(select 1 from vault.decrypted_secrets where name='project_url')
    or not exists(select 1 from vault.decrypted_secrets where name='sync_secret') then
    raise exception 'Create project_url and sync_secret in Supabase Vault before enabling sync.';
  end if;
end;
$$;
select cron.schedule(
  'limited-studio-price-sync',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='project_url') || '/functions/v1/sync-prices',
      headers := jsonb_build_object('Content-Type','application/json',
        'x-sync-secret',(select decrypted_secret from vault.decrypted_secrets where name='sync_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $job$
);
commit;
