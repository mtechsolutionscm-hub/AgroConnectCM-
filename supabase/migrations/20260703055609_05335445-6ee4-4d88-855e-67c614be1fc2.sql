CREATE TYPE public.role_request_status AS ENUM ('pending','approved','rejected');

CREATE TABLE public.role_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  status public.role_request_status NOT NULL DEFAULT 'pending',
  note TEXT,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX role_requests_one_pending
  ON public.role_requests (user_id, role)
  WHERE status = 'pending';

GRANT SELECT, INSERT ON public.role_requests TO authenticated;
GRANT ALL ON public.role_requests TO service_role;

ALTER TABLE public.role_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "role_req_read"
  ON public.role_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "role_req_insert_self"
  ON public.role_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending');

CREATE POLICY "role_req_admin_update"
  ON public.role_requests FOR UPDATE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.apply_role_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status <> 'approved' THEN
    INSERT INTO public.user_roles(user_id, role) VALUES (NEW.user_id, NEW.role)
      ON CONFLICT DO NOTHING;
    NEW.reviewed_at := now();
    NEW.reviewed_by := COALESCE(NEW.reviewed_by, auth.uid());
    INSERT INTO public.notifications(user_id, title, body, link)
      VALUES (NEW.user_id, 'Rôle accordé',
              'Votre demande de rôle (' || NEW.role || ') a été approuvée.', '/profil');
  ELSIF NEW.status = 'rejected' AND OLD.status <> 'rejected' THEN
    NEW.reviewed_at := now();
    NEW.reviewed_by := COALESCE(NEW.reviewed_by, auth.uid());
    INSERT INTO public.notifications(user_id, title, body, link)
      VALUES (NEW.user_id, 'Demande de rôle refusée',
              'Votre demande de rôle (' || NEW.role || ') a été refusée.', '/profil');
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_apply_role_request
  BEFORE UPDATE ON public.role_requests
  FOR EACH ROW EXECUTE FUNCTION public.apply_role_request();

CREATE OR REPLACE FUNCTION public.notify_role_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE admin_id UUID;
BEGIN
  FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role = 'admin' LOOP
    INSERT INTO public.notifications(user_id, title, body, link)
      VALUES (admin_id, 'Nouvelle demande de rôle',
              'Un utilisateur demande le rôle "' || NEW.role || '".', '/admin');
  END LOOP;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_notify_role_request
  AFTER INSERT ON public.role_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_role_request();

CREATE TRIGGER trg_role_req_updated
  BEFORE UPDATE ON public.role_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
