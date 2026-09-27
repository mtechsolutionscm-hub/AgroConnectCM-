CREATE OR REPLACE FUNCTION public.settle_order(_order_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    IF seller_sales_wallet IS NOT NULL AND esc.subtotal_fcfa > 0 THEN
      -- Record the sale in the seller's history, then book the cash already collected by hand.
      INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, related_order_id)
      VALUES (seller_sales_wallet, 'credit', esc.subtotal_fcfa, 'sale', 'completed',
              'Vente (paiement à la livraison) ' || _order_id, _order_id);
      INSERT INTO public.wallet_transactions(wallet_id, direction, amount_fcfa, category, status, description, related_order_id)
      VALUES (seller_sales_wallet, 'debit', esc.subtotal_fcfa, 'adjustment', 'completed',
              'Montant encaissé en espèces par le vendeur ' || _order_id, _order_id);
    END IF;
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
END $$;