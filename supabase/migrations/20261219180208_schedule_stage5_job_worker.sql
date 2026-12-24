-- Recovered from supabase_migrations.schema_migrations (applied SQL).
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'meridian-process-jobs',
  '* * * * *',
  $job$
    SELECT net.http_post(
      url := 'https://csprkdsiqbgvcuuiezsb.supabase.co/functions/v1/process-jobs',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-worker-token', (
          SELECT decrypted_secret
          FROM vault.decrypted_secrets
          WHERE name = 'meridian_worker_cron_token'
        )
      ),
      body := jsonb_build_object(
        'source', 'supabase-cron',
        'requested_at', now()
      ),
      timeout_milliseconds := 10000
    );
  $job$
);
