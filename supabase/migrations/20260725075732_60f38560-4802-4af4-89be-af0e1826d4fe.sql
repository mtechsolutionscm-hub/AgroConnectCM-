
CREATE TABLE public.cooperative_applications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  applicant_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  legal_name TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'cooperative',
  description TEXT,
  region TEXT,
  department TEXT,
  commune TEXT,
  country TEXT DEFAULT 'Cameroun',
  filieres TEXT[] NOT NULL DEFAULT '{}',
  member_count INTEGER,
  representative_name TEXT NOT NULL,
  representative_role TEXT,
  representative_phone TEXT NOT NULL,
  representative_email TEXT NOT NULL,
  id_number TEXT,
  id_doc_url TEXT,
  registration_number TEXT,
  registration_doc_url TEXT,
  bank_info TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note TEXT,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  cooperative_id UUID REFERENCES public.cooperatives(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.cooperative_applications TO authenticated;
GRANT ALL ON public.cooperative_applications TO service_role;

ALTER TABLE public.cooperative_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "applicants insert own" ON public.cooperative_applications
  FOR INSERT TO authenticated
  WITH CHECK (applicant_id = auth.uid());

CREATE POLICY "applicants view own" ON public.cooperative_applications
  FOR SELECT TO authenticated
  USING (applicant_id = auth.uid() OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'));

CREATE POLICY "admins update all" ON public.cooperative_applications
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'));

CREATE TRIGGER coop_apps_updated
  BEFORE UPDATE ON public.cooperative_applications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.apply_coop_application()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE new_coop_id UUID;
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved') THEN
    IF NEW.applicant_id IS NULL THEN RAISE EXCEPTION 'Application sans utilisateur associé'; END IF;
    INSERT INTO public.cooperatives (name, description, region, department, commune, country, owner_id, filieres, entity_type, contact_phone)
    VALUES (NEW.legal_name, NEW.description, NEW.region, NEW.department, NEW.commune, COALESCE(NEW.country,'Cameroun'),
            NEW.applicant_id, COALESCE(NEW.filieres,'{}'), COALESCE(NEW.entity_type,'cooperative'), NEW.representative_phone)
    RETURNING id INTO new_coop_id;
    NEW.cooperative_id := new_coop_id;
    NEW.reviewed_at := COALESCE(NEW.reviewed_at, now());
    NEW.reviewed_by := COALESCE(NEW.reviewed_by, auth.uid());
    INSERT INTO public.user_roles(user_id, role) VALUES (NEW.applicant_id, 'cooperative') ON CONFLICT DO NOTHING;
    INSERT INTO public.cooperative_members(cooperative_id, user_id, role)
      VALUES (new_coop_id, NEW.applicant_id, 'president') ON CONFLICT DO NOTHING;
    INSERT INTO public.notifications(user_id, title, body, link)
      VALUES (NEW.applicant_id, 'Coopérative approuvée',
              'Votre coopérative "' || NEW.legal_name || '" est activée. Vous pouvez ajouter des produits.',
              '/cooperatives/' || new_coop_id);
  ELSIF NEW.status = 'rejected' AND (OLD.status IS DISTINCT FROM 'rejected') THEN
    NEW.reviewed_at := COALESCE(NEW.reviewed_at, now());
    NEW.reviewed_by := COALESCE(NEW.reviewed_by, auth.uid());
    IF NEW.applicant_id IS NOT NULL THEN
      INSERT INTO public.notifications(user_id, title, body, link)
        VALUES (NEW.applicant_id, 'Demande refusée',
                'Votre demande "' || NEW.legal_name || '" a été refusée. ' || COALESCE(NEW.admin_note,''), '/form');
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER coop_apps_apply BEFORE UPDATE ON public.cooperative_applications
  FOR EACH ROW EXECUTE FUNCTION public.apply_coop_application();

CREATE OR REPLACE FUNCTION public.notify_coop_application()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin_id UUID;
BEGIN
  FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role = 'admin' LOOP
    INSERT INTO public.notifications(user_id, title, body, link)
    VALUES (admin_id, 'Nouvelle demande coopérative',
      'Coopérative "' || NEW.legal_name || '" en attente de validation KYC.', '/admin');
  END LOOP;
  RETURN NEW;
END $$;

CREATE TRIGGER coop_apps_notify AFTER INSERT ON public.cooperative_applications
  FOR EACH ROW EXECUTE FUNCTION public.notify_coop_application();

-- Storage policies for kyc-documents
CREATE POLICY "kyc upload own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'kyc-documents' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "kyc read own or admin" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'kyc-documents' AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
  ));
