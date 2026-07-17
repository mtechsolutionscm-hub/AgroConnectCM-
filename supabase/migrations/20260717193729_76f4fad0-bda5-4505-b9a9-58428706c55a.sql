
-- Cotisation atomique
CREATE OR REPLACE FUNCTION public.coop_contribute(_coop uuid, _amount bigint, _note text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  uid uuid := auth.uid();
  user_wallet uuid; coop_wallet uuid;
  contrib_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'auth requise'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'montant invalide'; END IF;
  IF NOT public.is_coop_member(uid, _coop) THEN RAISE EXCEPTION 'non membre'; END IF;

  SELECT id INTO user_wallet FROM public.wallets
    WHERE owner_kind='user' AND owner_id=uid AND kind='general' LIMIT 1;
  IF user_wallet IS NULL THEN RAISE EXCEPTION 'portefeuille utilisateur introuvable'; END IF;

  SELECT id INTO coop_wallet FROM public.wallets
    WHERE owner_kind='cooperative' AND owner_id=_coop AND kind='general' LIMIT 1;
  IF coop_wallet IS NULL THEN
    INSERT INTO public.wallets(owner_kind, owner_id, kind, label)
    VALUES ('cooperative', _coop, 'general', 'Trésorerie coopérative')
    RETURNING id INTO coop_wallet;
  END IF;

  IF (SELECT balance_fcfa FROM public.wallets WHERE id=user_wallet) < _amount THEN
    RAISE EXCEPTION 'solde insuffisant';
  END IF;

  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (user_wallet, 'debit', _amount, 'coop_contribution', 'completed',
            COALESCE('Cotisation : '||_note, 'Cotisation coopérative'), uid);
  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (coop_wallet, 'credit', _amount, 'coop_contribution', 'completed',
            'Cotisation reçue de '||uid::text, uid);

  INSERT INTO public.coop_contributions(cooperative_id, member_id, amount_fcfa, note)
    VALUES (_coop, uid, _amount, _note)
    RETURNING id INTO contrib_id;

  RETURN contrib_id;
END $$;

REVOKE ALL ON FUNCTION public.coop_contribute(uuid, bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.coop_contribute(uuid, bigint, text) TO authenticated;

-- Distribution atomique
CREATE OR REPLACE FUNCTION public.coop_distribute(_coop uuid, _total bigint, _method text, _note text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  uid uuid := auth.uid();
  coop_wallet uuid; dist_id uuid;
  m RECORD;
  member_count int;
  total_weight numeric;
  member_wallet uuid;
  share bigint;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'auth requise'; END IF;
  IF NOT (public.is_coop_officer(uid, _coop) OR private.has_role(uid, 'admin'::app_role)) THEN
    RAISE EXCEPTION 'réservé aux dirigeants';
  END IF;
  IF _total IS NULL OR _total <= 0 THEN RAISE EXCEPTION 'montant invalide'; END IF;
  IF _method NOT IN ('equal','weighted') THEN RAISE EXCEPTION 'méthode invalide'; END IF;

  SELECT id INTO coop_wallet FROM public.wallets
    WHERE owner_kind='cooperative' AND owner_id=_coop AND kind='general' LIMIT 1;
  IF coop_wallet IS NULL THEN RAISE EXCEPTION 'portefeuille coop introuvable'; END IF;
  IF (SELECT balance_fcfa FROM public.wallets WHERE id=coop_wallet) < _total THEN
    RAISE EXCEPTION 'trésorerie insuffisante';
  END IF;

  SELECT COUNT(*) INTO member_count FROM public.cooperative_members
    WHERE cooperative_id=_coop AND removed_at IS NULL;
  IF member_count = 0 THEN RAISE EXCEPTION 'aucun membre actif'; END IF;

  INSERT INTO public.coop_distributions(cooperative_id, initiated_by, total_amount_fcfa, method, note, completed_at)
    VALUES (_coop, uid, _total, _method, _note, now())
    RETURNING id INTO dist_id;

  -- Débit unique de la coop
  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (coop_wallet, 'debit', _total, 'coop_distribution', 'completed',
            COALESCE('Distribution : '||_note, 'Distribution coopérative'), uid);

  IF _method = 'weighted' THEN
    SELECT COALESCE(SUM(amount_fcfa),0) INTO total_weight
      FROM public.coop_contributions WHERE cooperative_id=_coop;
    IF total_weight = 0 THEN _method := 'equal'; END IF;
  END IF;

  FOR m IN
    SELECT cm.user_id,
      CASE WHEN _method='weighted' THEN COALESCE(
        (SELECT SUM(amount_fcfa) FROM public.coop_contributions
          WHERE cooperative_id=_coop AND member_id=cm.user_id), 0)::numeric
      ELSE 1::numeric END AS weight
    FROM public.cooperative_members cm
    WHERE cm.cooperative_id=_coop AND cm.removed_at IS NULL
  LOOP
    IF _method='weighted' THEN
      IF total_weight = 0 THEN share := _total / member_count;
      ELSE share := floor(_total * (m.weight / total_weight))::bigint;
      END IF;
    ELSE
      share := _total / member_count;
    END IF;

    IF share > 0 THEN
      SELECT id INTO member_wallet FROM public.wallets
        WHERE owner_kind='user' AND owner_id=m.user_id AND kind='general' LIMIT 1;
      IF member_wallet IS NULL THEN
        INSERT INTO public.wallets(owner_kind, owner_id, kind, label)
        VALUES ('user', m.user_id, 'general', 'Portefeuille')
        RETURNING id INTO member_wallet;
      END IF;

      INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
        VALUES (member_wallet, 'credit', share, 'coop_distribution', 'completed',
                'Distribution coopérative', uid);

      INSERT INTO public.coop_distribution_shares(distribution_id, member_id, amount_fcfa)
        VALUES (dist_id, m.user_id, share);
    END IF;
  END LOOP;

  RETURN dist_id;
END $$;

REVOKE ALL ON FUNCTION public.coop_distribute(uuid, bigint, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.coop_distribute(uuid, bigint, text, text) TO authenticated;
