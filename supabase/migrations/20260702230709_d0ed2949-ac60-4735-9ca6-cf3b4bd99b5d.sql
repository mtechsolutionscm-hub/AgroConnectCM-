
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS dispute_status text CHECK (dispute_status IN ('open','resolved_refund','resolved_release')),
  ADD COLUMN IF NOT EXISTS dispute_reason text,
  ADD COLUMN IF NOT EXISTS disputed_at timestamptz,
  ADD COLUMN IF NOT EXISTS disputed_by uuid REFERENCES auth.users(id);

-- Updated settle_order: for COD, debit seller sales wallet for platform+coop fees
CREATE OR REPLACE FUNCTION public.settle_order(_order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  esc RECORD; ord RECORD;
  seller_sales_wallet UUID; agency_sales_wallet UUID;
BEGIN
  SELECT * INTO esc FROM public.order_escrow WHERE order_id = _order_id FOR UPDATE;
  IF esc IS NULL OR esc.status <> 'held' THEN RETURN; END IF;
  SELECT * INTO ord FROM public.orders WHERE id = _order_id FOR UPDATE;

  SELECT id INTO seller_sales_wallet FROM public.wallets
    WHERE owner_kind='user' AND owner_id=ord.seller_id AND kind='sales' LIMIT 1;

  IF ord.payment_method = 'cod' THEN
    -- Seller collected cash physically; we only book the debt they owe for fees.
    IF seller_sales_wallet IS NOT NULL AND (esc.platform_fee_fcfa + esc.coop_fee_fcfa) > 0 THEN
      INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, related_order_id)
      VALUES (seller_sales_wallet, 'debit', esc.platform_fee_fcfa + esc.coop_fee_fcfa, 'commission_owed', 'completed',
              'Commissions dues (COD) ' || _order_id, _order_id);
    END IF;
  ELSE
    IF ord.seller_id IS NOT NULL AND esc.seller_net_fcfa > 0 AND seller_sales_wallet IS NOT NULL THEN
      INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, related_order_id)
      VALUES (seller_sales_wallet, 'credit', esc.seller_net_fcfa, 'escrow_release', 'completed',
              'Règlement commande ' || _order_id, _order_id);
    END IF;
  END IF;

  IF esc.agency_id IS NOT NULL AND esc.delivery_fee_fcfa > 0 THEN
    SELECT w.id INTO agency_sales_wallet
      FROM public.wallets w
      JOIN public.delivery_agencies da ON da.owner_id = w.owner_id
      WHERE da.id = esc.agency_id AND w.owner_kind='user' AND w.kind='sales' LIMIT 1;
    IF agency_sales_wallet IS NOT NULL THEN
      INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, related_order_id)
      VALUES (agency_sales_wallet, 'credit', esc.delivery_fee_fcfa, 'delivery_fee', 'completed',
              'Livraison commande ' || _order_id, _order_id);
    END IF;
  END IF;

  UPDATE public.point_ledger SET status='available'
    WHERE order_id = _order_id AND direction='earn' AND status='pending';

  UPDATE public.order_escrow SET status='released', released_at=now() WHERE order_id=_order_id;
  UPDATE public.orders SET status='settled', settled_at=now() WHERE id=_order_id;
END $function$;

-- Refund: reverses charge, cancels points, updates status
CREATE OR REPLACE FUNCTION public.refund_order(_order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  esc RECORD; ord RECORD;
  buyer_wallet UUID; coop_wallet UUID;
  refund_amount INTEGER;
BEGIN
  SELECT * INTO esc FROM public.order_escrow WHERE order_id = _order_id FOR UPDATE;
  IF esc IS NULL OR esc.status <> 'held' THEN
    RAISE EXCEPTION 'Escrow indisponible pour remboursement';
  END IF;
  SELECT * INTO ord FROM public.orders WHERE id = _order_id FOR UPDATE;

  refund_amount := esc.subtotal_fcfa + esc.delivery_fee_fcfa;

  -- Refund buyer for non-COD payments
  IF ord.payment_method IN ('wallet','momo') THEN
    SELECT id INTO buyer_wallet FROM public.wallets
      WHERE owner_kind='user' AND owner_id=ord.buyer_id AND kind='general' LIMIT 1;
    IF buyer_wallet IS NOT NULL THEN
      INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, related_order_id)
      VALUES (buyer_wallet, 'credit', refund_amount, 'refund', 'completed',
              'Remboursement commande ' || _order_id, _order_id);
    END IF;

    -- Reverse platform commission
    IF esc.platform_fee_fcfa > 0 THEN
      INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, related_order_id)
      VALUES ('00000000-0000-0000-0000-000000000001'::uuid, 'debit', esc.platform_fee_fcfa, 'commission_refund', 'completed',
              'Annulation commission ' || _order_id, _order_id);
    END IF;
    -- Reverse coop commission
    IF esc.coop_fee_fcfa > 0 AND esc.cooperative_id IS NOT NULL THEN
      SELECT id INTO coop_wallet FROM public.wallets
        WHERE owner_kind='cooperative' AND owner_id=esc.cooperative_id AND kind='general' LIMIT 1;
      IF coop_wallet IS NOT NULL THEN
        INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, related_order_id)
        VALUES (coop_wallet, 'debit', esc.coop_fee_fcfa, 'commission_refund', 'completed',
                'Annulation commission ' || _order_id, _order_id);
      END IF;
    END IF;
  END IF;

  -- Cancel pending points
  DELETE FROM public.point_ledger WHERE order_id=_order_id AND status='pending';

  UPDATE public.order_escrow SET status='refunded', released_at=now() WHERE order_id=_order_id;
  UPDATE public.orders
    SET status='refunded', dispute_status='resolved_refund'
    WHERE id=_order_id;
END $function$;
