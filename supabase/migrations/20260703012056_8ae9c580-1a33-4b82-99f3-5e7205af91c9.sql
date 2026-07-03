-- 1. Add image_urls array to listings, backfill from image_url
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS image_urls TEXT[] NOT NULL DEFAULT '{}';

UPDATE public.listings
SET image_urls = ARRAY[image_url]
WHERE image_url IS NOT NULL AND image_url <> '' AND (image_urls IS NULL OR array_length(image_urls, 1) IS NULL);

-- 2. Keep image_url in sync with image_urls[1] via trigger (back-compat for existing UI)
CREATE OR REPLACE FUNCTION public.sync_listing_image_url()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.image_urls IS NOT NULL AND array_length(NEW.image_urls, 1) >= 1 THEN
    NEW.image_url := NEW.image_urls[1];
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_listing_image_url ON public.listings;
CREATE TRIGGER trg_sync_listing_image_url
BEFORE INSERT OR UPDATE OF image_urls ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.sync_listing_image_url();

-- 3. Validation trigger: active listings must have 5..10 images (soft rule via trigger, not CHECK)
CREATE OR REPLACE FUNCTION public.validate_listing_images()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE cnt INTEGER;
BEGIN
  cnt := COALESCE(array_length(NEW.image_urls, 1), 0);
  IF NEW.is_active AND (cnt < 5 OR cnt > 10) THEN
    RAISE EXCEPTION 'Une annonce active doit contenir entre 5 et 10 photos (actuellement %)', cnt;
  END IF;
  IF cnt > 10 THEN
    RAISE EXCEPTION 'Maximum 10 photos par annonce';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_validate_listing_images ON public.listings;
CREATE TRIGGER trg_validate_listing_images
BEFORE INSERT OR UPDATE ON public.listings
FOR EACH ROW EXECUTE FUNCTION public.validate_listing_images();

-- 4. Storage RLS on listing-images bucket (bucket itself created via storage tool)
--    Auth users can read/write objects under {auth.uid()}/...
DROP POLICY IF EXISTS "listing_images_public_read" ON storage.objects;
CREATE POLICY "listing_images_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'listing-images');

DROP POLICY IF EXISTS "listing_images_owner_write" ON storage.objects;
CREATE POLICY "listing_images_owner_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'listing-images' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "listing_images_owner_update" ON storage.objects;
CREATE POLICY "listing_images_owner_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'listing-images' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "listing_images_owner_delete" ON storage.objects;
CREATE POLICY "listing_images_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'listing-images' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 5. Schedule NotchPay reconciler every 5 minutes via pg_cron + pg_net
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove any previous schedule with the same name so this migration is idempotent
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notchpay-reconcile-5min') THEN
    PERFORM cron.unschedule('notchpay-reconcile-5min');
  END IF;
END $$;

SELECT cron.schedule(
  'notchpay-reconcile-5min',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--540e94ca-1d57-43b6-a46e-36f36f2f481a.lovable.app/api/public/notchpay-reconcile',
    headers := '{"Content-Type":"application/json","apikey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV6ZHFrcWZzYm51d3J1cGl0ZHZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5MjU0NzcsImV4cCI6MjA5ODUwMTQ3N30.35k9ODuWq16A4OTOFwmchGi_Ce7QaUat9fbgiWcMeJs"}'::jsonb,
    body := '{"source":"pg_cron"}'::jsonb
  );
  $$
);