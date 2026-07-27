-- Idempotence renforcée: interdit deux crédits de commission pour la même commande/portefeuille
CREATE UNIQUE INDEX IF NOT EXISTS wallet_tx_commission_uniq
  ON public.wallet_transactions (related_order_id, wallet_id, category)
  WHERE category = 'commission' AND related_order_id IS NOT NULL;

-- Idempotence pour les crédits d'escrow et frais de livraison (settle_order)
CREATE UNIQUE INDEX IF NOT EXISTS wallet_tx_escrow_release_uniq
  ON public.wallet_transactions (related_order_id, wallet_id, category)
  WHERE category IN ('escrow_release','delivery_fee','commission_owed','refund','commission_refund')
    AND related_order_id IS NOT NULL;