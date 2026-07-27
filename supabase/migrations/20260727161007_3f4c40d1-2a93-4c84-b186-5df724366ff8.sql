
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Idempotent : unschedule si déjà existant
DO $$
BEGIN
  PERFORM cron.unschedule('notchpay-reconcile-sweep');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'notchpay-reconcile-sweep',
  '*/5 * * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://agroconnectcm.com/api/public/notchpay-reconcile',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV6ZHFrcWZzYm51d3J1cGl0ZHZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5MjU0NzcsImV4cCI6MjA5ODUwMTQ3N30.35k9ODuWq16A4OTOFwmchGi_Ce7QaUat9fbgiWcMeJs'
    ),
    body := '{}'::jsonb
  );
  $cron$
);
