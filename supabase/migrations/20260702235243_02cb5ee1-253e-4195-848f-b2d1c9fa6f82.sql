CREATE OR REPLACE FUNCTION public.notify_new_agency()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE admin_id UUID;
BEGIN
  IF NEW.is_active THEN RETURN NEW; END IF;
  FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role = 'admin' LOOP
    INSERT INTO public.notifications(user_id, title, body, link)
    VALUES (admin_id, 'Nouvelle agence à activer',
            'Agence "' || NEW.name || '" enregistrée par un transporteur.', '/admin');
  END LOOP;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_new_agency ON public.delivery_agencies;
CREATE TRIGGER trg_notify_new_agency
AFTER INSERT ON public.delivery_agencies
FOR EACH ROW EXECUTE FUNCTION public.notify_new_agency();