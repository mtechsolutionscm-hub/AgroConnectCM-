DO $$ BEGIN
  CREATE TYPE public.delivery_service_type AS ENUM ('urban','interurban','both');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.delivery_agencies
  ADD COLUMN IF NOT EXISTS service_type public.delivery_service_type NOT NULL DEFAULT 'both';