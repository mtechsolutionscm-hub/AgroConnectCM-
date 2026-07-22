-- 1. Retrait officier de la trésorerie coop vers un membre
CREATE OR REPLACE FUNCTION public.coop_wallet_withdraw(
  _coop uuid, _to_user uuid, _amount bigint, _note text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  coop_wallet uuid; member_wallet uuid; tx_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'auth requise'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'montant invalide'; END IF;
  IF NOT public.is_coop_officer(uid, _coop) THEN RAISE EXCEPTION 'réservé aux dirigeants'; END IF;
  IF NOT public.is_coop_member(_to_user, _coop) THEN RAISE EXCEPTION 'bénéficiaire non membre'; END IF;

  SELECT id INTO coop_wallet FROM public.wallets
    WHERE owner_kind='cooperative' AND owner_id=_coop AND kind='general' LIMIT 1;
  IF coop_wallet IS NULL THEN RAISE EXCEPTION 'portefeuille coop introuvable'; END IF;
  IF (SELECT balance_fcfa FROM public.wallets WHERE id=coop_wallet) < _amount THEN
    RAISE EXCEPTION 'trésorerie insuffisante';
  END IF;

  SELECT id INTO member_wallet FROM public.wallets
    WHERE owner_kind='user' AND owner_id=_to_user AND kind='general' LIMIT 1;
  IF member_wallet IS NULL THEN
    INSERT INTO public.wallets(owner_kind, owner_id, kind, label)
      VALUES ('user', _to_user, 'general', 'Portefeuille') RETURNING id INTO member_wallet;
  END IF;

  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (coop_wallet, 'debit', _amount, 'coop_distribution', 'completed',
            COALESCE('Retrait coop : '||_note, 'Retrait trésorerie coop'), uid);
  INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, created_by)
    VALUES (member_wallet, 'credit', _amount, 'coop_distribution', 'completed',
            COALESCE('Versement coop : '||_note, 'Versement coopérative'), uid)
    RETURNING id INTO tx_id;

  INSERT INTO public.notifications(user_id, title, body, link)
    VALUES (_to_user, 'Versement coopérative',
      'Vous avez reçu '||_amount||' FCFA de la coopérative.', '/cooperatives/'||_coop);
  RETURN tx_id;
END $$;

GRANT EXECUTE ON FUNCTION public.coop_wallet_withdraw(uuid,uuid,bigint,text) TO authenticated;

-- 2. Répertoire public des points focaux (nom, région, contact) via security-definer
CREATE OR REPLACE FUNCTION public.list_focal_points_public()
RETURNS TABLE (
  id uuid, full_name text, region text, country text,
  phone text, assigned_producers int, cooperative_name text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT fp.id,
         COALESCE(p.full_name, 'Point focal'),
         fp.region, fp.country, fp.phone, fp.assigned_producers,
         c.name
  FROM public.focal_points fp
  LEFT JOIN public.profiles p ON p.id = fp.user_id
  LEFT JOIN public.cooperatives c ON c.id = fp.cooperative_id
  WHERE fp.active = true
  ORDER BY fp.region, fp.country NULLS LAST;
$$;

GRANT EXECUTE ON FUNCTION public.list_focal_points_public() TO anon, authenticated;
