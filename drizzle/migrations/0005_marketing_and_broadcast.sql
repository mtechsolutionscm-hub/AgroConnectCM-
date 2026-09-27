CREATE TABLE public.marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  source_module text,
  source_id text,
  subject text NOT NULL,
  heading text NOT NULL,
  body text NOT NULL,
  image_url text,
  link text,
  audience jsonb NOT NULL DEFAULT '{}'::jsonb,
  send_email boolean NOT NULL DEFAULT true,
  send_push boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft',
  total integer NOT NULL DEFAULT 0,
  sent integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  pushed integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_campaigns TO authenticated;
GRANT ALL ON public.marketing_campaigns TO service_role;
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins manage campaigns" ON public.marketing_campaigns FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'));

CREATE TABLE public.marketing_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
  email text,
  user_id uuid,
  status text NOT NULL DEFAULT 'pending',
  error text,
  sent_at timestamptz,
  UNIQUE (campaign_id, email)
);
CREATE INDEX ON public.marketing_recipients (campaign_id, status);
GRANT SELECT ON public.marketing_recipients TO authenticated;
GRANT ALL ON public.marketing_recipients TO service_role;
ALTER TABLE public.marketing_recipients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read recipients" ON public.marketing_recipients FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'));

CREATE TABLE public.marketing_contacts (
  email text PRIMARY KEY,
  name text,
  tag text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_contacts TO authenticated;
GRANT ALL ON public.marketing_contacts TO service_role;
ALTER TABLE public.marketing_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins manage contacts" ON public.marketing_contacts FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'));

CREATE TABLE public.marketing_unsubscribes (
  email text PRIMARY KEY,
  token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18), 'hex'),
  unsubscribed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.marketing_unsubscribes TO authenticated;
GRANT ALL ON public.marketing_unsubscribes TO service_role;
ALTER TABLE public.marketing_unsubscribes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read unsubscribes" ON public.marketing_unsubscribes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'));

-- Auto-notify all non-institution users on new items
CREATE OR REPLACE FUNCTION public.notify_all_on_new_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _title text; _body text; _link text; _creator uuid;
BEGIN
  IF TG_TABLE_NAME = 'listings' THEN
    IF NOT NEW.is_active THEN RETURN NEW; END IF;
    _title := 'Nouveau produit : ' || NEW.title; _body := coalesce(NEW.region,'') || ' · ' || NEW.price_cfa || ' FCFA / ' || NEW.unit;
    _link := '/marketplace/' || NEW.id; _creator := NEW.seller_id;
  ELSIF TG_TABLE_NAME = 'jobs' THEN
    _title := 'Nouvelle offre d''emploi : ' || NEW.title; _body := coalesce(NEW.location,''); _link := '/jobs'; _creator := NEW.poster_id;
  ELSIF TG_TABLE_NAME = 'training_modules' THEN
    IF NOT NEW.is_published THEN RETURN NEW; END IF;
    _title := 'Nouvelle formation : ' || NEW.title; _body := coalesce(left(NEW.description,140),''); _link := '/trainings'; _creator := NEW.author_id;
  ELSIF TG_TABLE_NAME = 'climate_alerts' THEN
    _title := 'Alerte climat (' || NEW.region || ') : ' || NEW.title; _body := left(NEW.message,160); _link := '/alerts'; _creator := NEW.created_by;
  ELSIF TG_TABLE_NAME = 'cooperatives' THEN
    _title := 'Nouvelle coopérative : ' || NEW.name; _body := coalesce(NEW.region,''); _link := '/cooperatives'; _creator := NEW.owner_id;
  ELSE RETURN NEW; END IF;

  INSERT INTO public.notifications (user_id, title, body, link)
  SELECT p.id, left(_title,200), _body, _link FROM public.profiles p
  WHERE p.id IS DISTINCT FROM _creator
    AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role = 'institution');
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notify_all_on_new_item: %', SQLERRM;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_notify_new_listing AFTER INSERT ON public.listings FOR EACH ROW EXECUTE FUNCTION public.notify_all_on_new_item();
CREATE TRIGGER trg_notify_new_job AFTER INSERT ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.notify_all_on_new_item();
CREATE TRIGGER trg_notify_new_training AFTER INSERT ON public.training_modules FOR EACH ROW EXECUTE FUNCTION public.notify_all_on_new_item();
CREATE TRIGGER trg_notify_new_alert AFTER INSERT ON public.climate_alerts FOR EACH ROW EXECUTE FUNCTION public.notify_all_on_new_item();
CREATE TRIGGER trg_notify_new_coop AFTER INSERT ON public.cooperatives FOR EACH ROW EXECUTE FUNCTION public.notify_all_on_new_item();