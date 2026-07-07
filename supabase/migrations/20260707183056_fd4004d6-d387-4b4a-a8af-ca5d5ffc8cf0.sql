ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'commission_owed';
ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'commission_refund';