
-- 1. Table order_events
CREATE TABLE IF NOT EXISTS public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  actor_id UUID NULL,
  actor_role TEXT NULL,
  message TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_events_order_created ON public.order_events(order_id, created_at DESC);

GRANT SELECT ON public.order_events TO authenticated;
GRANT ALL ON public.order_events TO service_role;

ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;

-- 2. Helper: is party of an order (buyer/seller/agency-owner/coop-member/admin)
CREATE OR REPLACE FUNCTION public.is_order_party(_user UUID, _order UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    LEFT JOIN public.delivery_agencies da ON da.id = o.delivery_agency_id
    WHERE o.id = _order
      AND (
        o.buyer_id = _user
        OR o.seller_id = _user
        OR da.owner_id = _user
        OR (o.cooperative_id IS NOT NULL AND public.is_coop_member(_user, o.cooperative_id))
      )
  )
  OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user AND role = 'admin');
$$;

CREATE POLICY "Parties can read order events"
  ON public.order_events FOR SELECT
  TO authenticated
  USING (public.is_order_party(auth.uid(), order_id));

-- 3. Log helper
CREATE OR REPLACE FUNCTION public.log_order_event(
  _order UUID, _kind TEXT, _actor UUID, _actor_role TEXT, _message TEXT, _meta JSONB
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.order_events(order_id, kind, actor_id, actor_role, message, metadata)
  VALUES (_order, _kind, _actor, _actor_role, _message, COALESCE(_meta, '{}'::jsonb));
END $$;

-- 4. Enrich notify_order_status to also log events
CREATE OR REPLACE FUNCTION public.notify_order_status()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE
  admin_id UUID;
  agent_owner UUID;
BEGIN
  IF TG_OP='INSERT' THEN
    PERFORM public.log_order_event(NEW.id, 'order_created', NEW.buyer_id, 'buyer',
      'Commande créée — mode ' || COALESCE(NEW.payment_method, '—'),
      jsonb_build_object('total_cfa', NEW.total_cfa, 'payment_method', NEW.payment_method));

    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Commande enregistrée','Votre commande #'||substr(NEW.id::text,1,8)||' est en cours de traitement.','/orders/'||NEW.id);
    IF NEW.seller_id IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(NEW.seller_id,'Nouvelle commande','Vous avez reçu une commande de '||NEW.total_cfa||' FCFA.','/orders/'||NEW.id);
    END IF;
    IF NEW.delivery_agency_id IS NOT NULL THEN
      SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
      IF agent_owner IS NOT NULL THEN
        INSERT INTO public.notifications(user_id,title,body,link)
        VALUES(agent_owner,'Nouvelle livraison à effectuer','Commande #'||substr(NEW.id::text,1,8)||' à livrer à '||COALESCE(NEW.delivery_address,'—'),'/deliveries');
      END IF;
    END IF;
    FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(admin_id,'Nouvelle commande plateforme','Commande #'||substr(NEW.id::text,1,8)||' — '||NEW.total_cfa||' FCFA','/admin');
    END LOOP;

  ELSIF TG_OP='UPDATE' AND NEW.status<>OLD.status THEN
    PERFORM public.log_order_event(NEW.id, 'status_' || NEW.status::text, auth.uid(), NULL,
      'Statut : ' || OLD.status::text || ' → ' || NEW.status::text,
      jsonb_build_object('from', OLD.status, 'to', NEW.status));

    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Commande mise à jour','Statut : '||NEW.status::text,'/orders/'||NEW.id);
    IF NEW.seller_id IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(NEW.seller_id,'Commande #'||substr(NEW.id::text,1,8),'Nouveau statut : '||NEW.status::text,'/orders/'||NEW.id);
    END IF;
    IF NEW.status IN ('paid','shipped') AND NEW.delivery_agency_id IS NOT NULL THEN
      SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
      IF agent_owner IS NOT NULL THEN
        INSERT INTO public.notifications(user_id,title,body,link)
        VALUES(agent_owner,'Commande à livrer','Commande #'||substr(NEW.id::text,1,8)||' prête pour livraison.','/deliveries');
      END IF;
    END IF;
    FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(admin_id,'Étape commande','#'||substr(NEW.id::text,1,8)||' → '||NEW.status::text,'/admin');
    END LOOP;
  END IF;

  -- Agency assignment / re-assignment
  IF TG_OP='UPDATE' AND COALESCE(NEW.delivery_agency_id::text,'') <> COALESCE(OLD.delivery_agency_id::text,'')
     AND NEW.delivery_agency_id IS NOT NULL THEN
    PERFORM public.log_order_event(NEW.id, 'agency_assigned', auth.uid(), NULL,
      'Livraison prise en charge par une agence',
      jsonb_build_object('agency_id', NEW.delivery_agency_id));
    SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
    IF agent_owner IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(agent_owner,'Livraison assignée','Commande #'||substr(NEW.id::text,1,8),'/deliveries');
    END IF;
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Livreur assigné','Un livreur va prendre en charge votre commande #'||substr(NEW.id::text,1,8),'/orders/'||NEW.id);
  END IF;

  RETURN NEW;
END $function$;

-- 5. Signature events + notifications
CREATE OR REPLACE FUNCTION public.log_order_signature_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  ord RECORD;
  admin_id UUID;
BEGIN
  SELECT id, buyer_id, seller_id, delivery_agency_id FROM public.orders WHERE id = NEW.order_id INTO ord;

  PERFORM public.log_order_event(NEW.order_id,
    CASE WHEN NEW.role::text = 'agent' THEN 'signed_by_agent' ELSE 'signed_by_buyer' END,
    NEW.signer_id, NEW.role::text,
    CASE WHEN NEW.role::text = 'agent' THEN 'Livreur : livraison confirmée par code'
         ELSE 'Acheteur : réception confirmée' END,
    jsonb_build_object('notes', NEW.notes));

  -- Notify all parties
  IF ord.buyer_id IS NOT NULL AND NEW.role::text = 'agent' THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(ord.buyer_id,'Livraison validée','Le livreur a confirmé la remise de votre commande #'||substr(ord.id::text,1,8),'/orders/'||ord.id);
  END IF;
  IF ord.seller_id IS NOT NULL THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(ord.seller_id,'Preuve de livraison',
      CASE WHEN NEW.role::text = 'agent' THEN 'Livreur a signé la livraison' ELSE 'Acheteur a confirmé la réception' END
        ||' — commande #'||substr(ord.id::text,1,8),
      '/orders/'||ord.id);
  END IF;
  FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(admin_id,'Signature commande',
      'Rôle '||NEW.role::text||' — #'||substr(ord.id::text,1,8),
      '/admin');
  END LOOP;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_log_order_signature ON public.order_signatures;
CREATE TRIGGER trg_log_order_signature
  AFTER INSERT ON public.order_signatures
  FOR EACH ROW EXECUTE FUNCTION public.log_order_signature_event();

-- De-duplicate the double status trigger (both call same fn)
DROP TRIGGER IF EXISTS orders_notify ON public.orders;
DROP TRIGGER IF EXISTS trg_dual_sig ON public.order_signatures;
