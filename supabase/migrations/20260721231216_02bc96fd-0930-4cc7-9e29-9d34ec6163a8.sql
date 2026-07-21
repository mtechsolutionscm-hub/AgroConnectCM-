
-- === Tontines ===
CREATE TABLE IF NOT EXISTS public.coop_tontines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  cycle_amount_fcfa BIGINT NOT NULL CHECK (cycle_amount_fcfa > 0),
  frequency TEXT NOT NULL DEFAULT 'monthly',
  current_turn INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coop_tontines TO authenticated;
GRANT ALL ON public.coop_tontines TO service_role;
ALTER TABLE public.coop_tontines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "coop members read tontines" ON public.coop_tontines FOR SELECT TO authenticated
  USING (public.is_coop_member(auth.uid(), cooperative_id));
CREATE POLICY "officers manage tontines" ON public.coop_tontines FOR ALL TO authenticated
  USING (public.is_coop_officer(auth.uid(), cooperative_id))
  WITH CHECK (public.is_coop_officer(auth.uid(), cooperative_id));

CREATE TABLE IF NOT EXISTS public.coop_tontine_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tontine_id UUID NOT NULL REFERENCES public.coop_tontines(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  turn_order INT NOT NULL,
  paid_at TIMESTAMPTZ,
  paid_amount_fcfa BIGINT DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tontine_id, user_id),
  UNIQUE(tontine_id, turn_order)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coop_tontine_members TO authenticated;
GRANT ALL ON public.coop_tontine_members TO service_role;
ALTER TABLE public.coop_tontine_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read tontine members" ON public.coop_tontine_members FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.coop_tontines t
    WHERE t.id = tontine_id AND public.is_coop_member(auth.uid(), t.cooperative_id)));
CREATE POLICY "officers manage tontine members" ON public.coop_tontine_members FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.coop_tontines t
    WHERE t.id = tontine_id AND public.is_coop_officer(auth.uid(), t.cooperative_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.coop_tontines t
    WHERE t.id = tontine_id AND public.is_coop_officer(auth.uid(), t.cooperative_id)));

CREATE OR REPLACE FUNCTION public.tontine_contribute(_tontine uuid, _amount bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  coop_id uuid;
  user_wallet uuid; coop_wallet uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'auth requise'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'montant invalide'; END IF;
  SELECT cooperative_id INTO coop_id FROM public.coop_tontines WHERE id = _tontine;
  IF coop_id IS NULL THEN RAISE EXCEPTION 'tontine introuvable'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.coop_tontine_members WHERE tontine_id=_tontine AND user_id=uid) THEN
    RAISE EXCEPTION 'non inscrit à la tontine';
  END IF;

  SELECT id INTO user_wallet FROM public.wallets WHERE owner_kind='user' AND owner_id=uid AND kind='general' LIMIT 1;
  SELECT id INTO coop_wallet FROM public.wallets WHERE owner_kind='cooperative' AND owner_id=coop_id AND kind='general' LIMIT 1;
  IF user_wallet IS NULL OR coop_wallet IS NULL THEN RAISE EXCEPTION 'portefeuille introuvable'; END IF;
  IF (SELECT balance_fcfa FROM public.wallets WHERE id=user_wallet) < _amount THEN
    RAISE EXCEPTION 'solde insuffisant';
  END IF;

  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (user_wallet, 'debit', _amount, 'coop_contribution', 'completed', 'Tontine', uid);
  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (coop_wallet, 'credit', _amount, 'coop_contribution', 'completed', 'Tontine reçue', uid);

  UPDATE public.coop_tontine_members
    SET paid_amount_fcfa = COALESCE(paid_amount_fcfa,0) + _amount, paid_at = COALESCE(paid_at, now())
    WHERE tontine_id = _tontine AND user_id = uid;
END $$;

CREATE OR REPLACE FUNCTION public.tontine_payout(_tontine uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  t RECORD;
  target_user uuid;
  coop_wallet uuid; member_wallet uuid;
  payout_amount bigint;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'auth requise'; END IF;
  SELECT * INTO t FROM public.coop_tontines WHERE id = _tontine FOR UPDATE;
  IF t IS NULL THEN RAISE EXCEPTION 'tontine introuvable'; END IF;
  IF NOT public.is_coop_officer(uid, t.cooperative_id) THEN RAISE EXCEPTION 'réservé aux dirigeants'; END IF;

  SELECT user_id INTO target_user FROM public.coop_tontine_members
    WHERE tontine_id = _tontine AND turn_order = t.current_turn;
  IF target_user IS NULL THEN RAISE EXCEPTION 'aucun bénéficiaire pour le tour %', t.current_turn; END IF;

  SELECT COUNT(*) * t.cycle_amount_fcfa INTO payout_amount
    FROM public.coop_tontine_members WHERE tontine_id = _tontine;

  SELECT id INTO coop_wallet FROM public.wallets WHERE owner_kind='cooperative' AND owner_id=t.cooperative_id AND kind='general' LIMIT 1;
  IF (SELECT balance_fcfa FROM public.wallets WHERE id=coop_wallet) < payout_amount THEN
    RAISE EXCEPTION 'trésorerie coop insuffisante';
  END IF;
  SELECT id INTO member_wallet FROM public.wallets WHERE owner_kind='user' AND owner_id=target_user AND kind='general' LIMIT 1;
  IF member_wallet IS NULL THEN RAISE EXCEPTION 'portefeuille bénéficiaire introuvable'; END IF;

  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (coop_wallet, 'debit', payout_amount, 'coop_distribution', 'completed', 'Tontine — tour ' || t.current_turn, uid);
  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (member_wallet, 'credit', payout_amount, 'coop_distribution', 'completed', 'Tontine reçue — tour ' || t.current_turn, uid);

  UPDATE public.coop_tontines
    SET current_turn = current_turn + 1,
        status = CASE WHEN current_turn + 1 > (SELECT COUNT(*) FROM public.coop_tontine_members WHERE tontine_id=_tontine) THEN 'completed' ELSE 'active' END,
        updated_at = now()
    WHERE id = _tontine;

  INSERT INTO public.notifications(user_id, title, body, link)
    VALUES (target_user, 'Tontine reçue', 'Vous avez reçu ' || payout_amount || ' FCFA (tontine).', '/cooperatives/' || t.cooperative_id);

  RETURN target_user;
END $$;

CREATE TRIGGER trg_tontines_updated_at BEFORE UPDATE ON public.coop_tontines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- === Fix admin notifications: pointer vers /orders/{id} au lieu de /admin ===
CREATE OR REPLACE FUNCTION public.notify_order_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $function$
DECLARE
  admin_id UUID;
  agent_owner UUID;
BEGIN
  IF TG_OP='INSERT' THEN
    PERFORM public.log_order_event(NEW.id, 'order_created', NEW.buyer_id, 'buyer',
      'Commande créée — mode ' || COALESCE(NEW.payment_method::text, '—'),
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
        VALUES(agent_owner,'Nouvelle livraison à effectuer','Commande #'||substr(NEW.id::text,1,8)||' à livrer à '||COALESCE(NEW.delivery_address,'—'),'/orders/'||NEW.id);
      END IF;
    END IF;
    FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(admin_id,'Nouvelle commande plateforme','Commande #'||substr(NEW.id::text,1,8)||' — '||NEW.total_cfa||' FCFA','/orders/'||NEW.id);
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
        VALUES(agent_owner,'Commande à livrer','Commande #'||substr(NEW.id::text,1,8)||' prête pour livraison.','/orders/'||NEW.id);
      END IF;
    END IF;
    FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(admin_id,'Étape commande','#'||substr(NEW.id::text,1,8)||' → '||NEW.status::text,'/orders/'||NEW.id);
    END LOOP;
  END IF;

  IF TG_OP='UPDATE' AND COALESCE(NEW.delivery_agency_id::text,'') <> COALESCE(OLD.delivery_agency_id::text,'')
     AND NEW.delivery_agency_id IS NOT NULL THEN
    PERFORM public.log_order_event(NEW.id, 'agency_assigned', auth.uid(), NULL,
      'Livraison prise en charge par une agence',
      jsonb_build_object('agency_id', NEW.delivery_agency_id));
    SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
    IF agent_owner IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(agent_owner,'Livraison assignée','Commande #'||substr(NEW.id::text,1,8),'/orders/'||NEW.id);
    END IF;
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Livreur assigné','Un livreur va prendre en charge votre commande #'||substr(NEW.id::text,1,8),'/orders/'||NEW.id);
  END IF;

  RETURN NEW;
END $function$;
