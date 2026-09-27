CREATE TABLE public.recruiter_profiles (
  user_id uuid PRIMARY KEY,
  org_name text NOT NULL,
  org_type text NOT NULL DEFAULT 'entreprise',
  description text, website text, email text, phone text, region text, logo_url text,
  is_verified boolean NOT NULL DEFAULT false,
  is_suspended boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.recruiter_profiles TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recruiter_profiles TO authenticated;
GRANT ALL ON public.recruiter_profiles TO service_role;
ALTER TABLE public.recruiter_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rp read" ON public.recruiter_profiles FOR SELECT USING (true);
CREATE POLICY "rp insert own" ON public.recruiter_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND is_verified = false AND is_suspended = false);
CREATE POLICY "rp update" ON public.recruiter_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid() OR private.has_role(auth.uid(),'admin'));
CREATE POLICY "rp delete admin" ON public.recruiter_profiles FOR DELETE TO authenticated USING (private.has_role(auth.uid(),'admin'));
CREATE TRIGGER rp_updated BEFORE UPDATE ON public.recruiter_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_recruiter_flags() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT private.has_role(auth.uid(),'admin') THEN
    NEW.is_verified := OLD.is_verified; NEW.is_suspended := OLD.is_suspended;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER rp_guard BEFORE UPDATE ON public.recruiter_profiles FOR EACH ROW EXECUTE FUNCTION public.guard_recruiter_flags();

ALTER TABLE public.jobs
  ADD COLUMN missions text, ADD COLUMN profile_sought text, ADD COLUMN skills text[] NOT NULL DEFAULT '{}',
  ADD COLUMN experience_level text, ADD COLUMN contract_type text, ADD COLUMN opportunity_type text NOT NULL DEFAULT 'emploi',
  ADD COLUMN sector text, ADD COLUMN region text, ADD COLUMN deadline date, ADD COLUMN how_to_apply text,
  ADD COLUMN require_cv boolean NOT NULL DEFAULT true, ADD COLUMN require_cover_letter boolean NOT NULL DEFAULT false,
  ADD COLUMN moderation_status text NOT NULL DEFAULT 'approved', ADD COLUMN views integer NOT NULL DEFAULT 0;

ALTER TABLE public.job_applications
  ADD COLUMN full_name text, ADD COLUMN email text, ADD COLUMN phone text,
  ADD COLUMN cv_path text, ADD COLUMN cover_letter_path text, ADD COLUMN recruiter_note text,
  ADD COLUMN pipeline_stage text NOT NULL DEFAULT 'nouveau',
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS job_app_unique ON public.job_applications(job_id, applicant_id);

CREATE TABLE public.job_views (
  user_id uuid NOT NULL, job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, job_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_views TO authenticated;
GRANT ALL ON public.job_views TO service_role;
ALTER TABLE public.job_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "jv own" ON public.job_views FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.job_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
  keyword text, sector text, region text, contract_type text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_alerts TO authenticated;
GRANT ALL ON public.job_alerts TO service_role;
ALTER TABLE public.job_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "jal own" ON public.job_alerts FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.increment_job_view(_job uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
  UPDATE public.jobs SET views = views + 1 WHERE id = _job;
$$;
GRANT EXECUTE ON FUNCTION public.increment_job_view(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_job_application() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j record;
BEGIN
  SELECT id, title, poster_id INTO j FROM public.jobs WHERE id = NEW.job_id;
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notifications(user_id,title,body,link) VALUES
      (j.poster_id, 'Nouvelle candidature', 'Une candidature a été reçue pour « '||j.title||' »', '/jobs/'||j.id),
      (NEW.applicant_id, 'Candidature envoyée', 'Votre candidature pour « '||j.title||' » a bien été reçue', '/jobs/me');
  ELSIF NEW.status IS DISTINCT FROM OLD.status OR NEW.pipeline_stage IS DISTINCT FROM OLD.pipeline_stage THEN
    INSERT INTO public.notifications(user_id,title,body,link) VALUES
      (NEW.applicant_id, 'Candidature mise à jour', 'Votre candidature pour « '||j.title||' » : '||NEW.pipeline_stage, '/jobs/me');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ja_notify AFTER INSERT OR UPDATE ON public.job_applications FOR EACH ROW EXECUTE FUNCTION public.notify_job_application();
CREATE TRIGGER ja_updated BEFORE UPDATE ON public.job_applications FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.notify_job_closed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status = 'closed' AND OLD.status <> 'closed' THEN
    INSERT INTO public.notifications(user_id,title,body,link)
      SELECT applicant_id, 'Offre clôturée', 'L''offre « '||NEW.title||' » est clôturée', '/jobs/me' FROM public.job_applications WHERE job_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER jobs_closed_notify AFTER UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.notify_job_closed();

CREATE OR REPLACE FUNCTION public.notify_job_alerts() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  INSERT INTO public.notifications(user_id,title,body,link)
  SELECT DISTINCT a.user_id, 'Offre correspondant à votre alerte', NEW.title, '/jobs/'||NEW.id
  FROM public.job_alerts a
  WHERE a.user_id <> NEW.poster_id
    AND (a.keyword IS NULL OR NEW.title ILIKE '%'||a.keyword||'%' OR coalesce(NEW.description,'') ILIKE '%'||a.keyword||'%')
    AND (a.sector IS NULL OR a.sector = NEW.sector)
    AND (a.region IS NULL OR a.region = NEW.region)
    AND (a.contract_type IS NULL OR a.contract_type = NEW.contract_type);
  RETURN NEW;
END $$;
CREATE TRIGGER jobs_alerts_notify AFTER INSERT ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.notify_job_alerts();

CREATE POLICY "jobdocs upload own" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='job-documents' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "jobdocs read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='job-documents' AND (
  (storage.foldername(name))[1] = auth.uid()::text
  OR private.has_role(auth.uid(),'admin')
  OR EXISTS (SELECT 1 FROM public.job_applications a JOIN public.jobs j ON j.id=a.job_id
     WHERE j.poster_id = auth.uid() AND (a.cv_path = name OR a.cover_letter_path = name))));