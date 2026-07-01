
DO $$ BEGIN CREATE TYPE public.shipment_status AS ENUM ('open','accepted','in_transit','delivered','cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.job_status AS ENUM ('open','closed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.application_status AS ENUM ('pending','accepted','rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.alert_severity AS ENUM ('info','warning','critical'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.training_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, description TEXT,
  category TEXT NOT NULL DEFAULT 'agroecologie',
  content_url TEXT, duration_min INT DEFAULT 30,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.training_modules TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.training_modules TO authenticated;
GRANT ALL ON public.training_modules TO service_role;
ALTER TABLE public.training_modules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tm read" ON public.training_modules FOR SELECT USING (is_published OR author_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "tm insert" ON public.training_modules FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
CREATE POLICY "tm update" ON public.training_modules FOR UPDATE TO authenticated USING (author_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "tm delete" ON public.training_modules FOR DELETE TO authenticated USING (author_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TRIGGER tm_updated BEFORE UPDATE ON public.training_modules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.training_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES public.training_modules(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  progress INT NOT NULL DEFAULT 0, completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(module_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.training_enrollments TO authenticated;
GRANT ALL ON public.training_enrollments TO service_role;
ALTER TABLE public.training_enrollments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "te own" ON public.training_enrollments FOR ALL TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin')) WITH CHECK (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poster_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, description TEXT,
  category TEXT NOT NULL DEFAULT 'agriculture',
  location TEXT, salary_cfa INT,
  status public.job_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.jobs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.jobs TO authenticated;
GRANT ALL ON public.jobs TO service_role;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "jobs read" ON public.jobs FOR SELECT USING (true);
CREATE POLICY "jobs insert" ON public.jobs FOR INSERT TO authenticated WITH CHECK (poster_id = auth.uid());
CREATE POLICY "jobs update" ON public.jobs FOR UPDATE TO authenticated USING (poster_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "jobs delete" ON public.jobs FOR DELETE TO authenticated USING (poster_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TRIGGER jobs_updated BEFORE UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.job_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  applicant_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT,
  status public.application_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(job_id, applicant_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_applications TO authenticated;
GRANT ALL ON public.job_applications TO service_role;
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ja read" ON public.job_applications FOR SELECT TO authenticated USING (
  applicant_id = auth.uid()
  OR EXISTS(SELECT 1 FROM public.jobs j WHERE j.id = job_id AND j.poster_id = auth.uid())
  OR public.has_role(auth.uid(),'admin')
);
CREATE POLICY "ja insert" ON public.job_applications FOR INSERT TO authenticated WITH CHECK (applicant_id = auth.uid());
CREATE POLICY "ja update" ON public.job_applications FOR UPDATE TO authenticated USING (
  EXISTS(SELECT 1 FROM public.jobs j WHERE j.id = job_id AND j.poster_id = auth.uid())
  OR public.has_role(auth.uid(),'admin')
);

CREATE TABLE IF NOT EXISTS public.climate_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  region TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL,
  severity public.alert_severity NOT NULL DEFAULT 'info',
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(), ends_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.climate_alerts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.climate_alerts TO authenticated;
GRANT ALL ON public.climate_alerts TO service_role;
ALTER TABLE public.climate_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ca read" ON public.climate_alerts FOR SELECT USING (true);
CREATE POLICY "ca insert" ON public.climate_alerts FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "ca update" ON public.climate_alerts FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "ca delete" ON public.climate_alerts FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE TABLE IF NOT EXISTS public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transporter_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  pickup_location TEXT NOT NULL, dropoff_location TEXT NOT NULL,
  weight_kg NUMERIC(10,2), price_cfa INT NOT NULL DEFAULT 0,
  status public.shipment_status NOT NULL DEFAULT 'open', notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shipments TO authenticated;
GRANT ALL ON public.shipments TO service_role;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sh read" ON public.shipments FOR SELECT TO authenticated USING (
  requester_id = auth.uid() OR transporter_id = auth.uid()
  OR (status = 'open' AND public.has_role(auth.uid(),'transporter'))
  OR public.has_role(auth.uid(),'admin')
);
CREATE POLICY "sh insert" ON public.shipments FOR INSERT TO authenticated WITH CHECK (requester_id = auth.uid());
CREATE POLICY "sh update" ON public.shipments FOR UPDATE TO authenticated USING (
  requester_id = auth.uid() OR transporter_id = auth.uid()
  OR (status = 'open' AND public.has_role(auth.uid(),'transporter'))
  OR public.has_role(auth.uid(),'admin')
);
CREATE POLICY "sh delete" ON public.shipments FOR DELETE TO authenticated USING (requester_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TRIGGER sh_updated BEFORE UPDATE ON public.shipments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.processing_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transformer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  input_listing_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
  output_listing_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
  input_quantity NUMERIC(10,2) NOT NULL DEFAULT 0,
  output_quantity NUMERIC(10,2) NOT NULL DEFAULT 0,
  process_type TEXT NOT NULL DEFAULT 'transformation',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.processing_batches TO authenticated;
GRANT ALL ON public.processing_batches TO service_role;
ALTER TABLE public.processing_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pb own" ON public.processing_batches FOR ALL TO authenticated USING (transformer_id = auth.uid() OR public.has_role(auth.uid(),'admin')) WITH CHECK (transformer_id = auth.uid());
CREATE TRIGGER pb_updated BEFORE UPDATE ON public.processing_batches FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$ BEGIN
  CREATE POLICY "profiles admin read all" ON public.profiles FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "roles admin read" ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin') OR user_id = auth.uid());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "roles admin write" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'admin'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "roles admin delete" ON public.user_roles FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE is_first boolean;
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), NEW.email)
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;
  SELECT NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role='admin') INTO is_first;
  IF is_first THEN INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id,'admin') ON CONFLICT DO NOTHING; END IF;
  INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id,'customer') ON CONFLICT DO NOTHING;
  RETURN NEW;
END $function$;

UPDATE public.profiles p SET email = u.email FROM auth.users u WHERE p.id = u.id AND (p.email IS NULL OR p.email = '');
