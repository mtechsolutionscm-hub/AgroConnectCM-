
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'pending_payment' BEFORE 'pending';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'paid' AFTER 'confirmed';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'delivered_by_agent' AFTER 'shipped';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'delivered_confirmed' AFTER 'delivered_by_agent';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'settled' AFTER 'delivered_confirmed';
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'refunded' AFTER 'cancelled';

ALTER TYPE public.wallet_owner_kind ADD VALUE IF NOT EXISTS 'platform';
ALTER TYPE public.wallet_owner_kind ADD VALUE IF NOT EXISTS 'agency';

ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'commission';
ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'delivery_fee';
ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'refund';
ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'escrow_hold';
ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'escrow_release';
ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'points_redeem';

DO $$ BEGIN CREATE TYPE public.payment_method AS ENUM ('momo','wallet','cod'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.escrow_status AS ENUM ('held','released','refunded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.signature_role AS ENUM ('agent','buyer'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.point_direction AS ENUM ('earn','redeem'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.point_status AS ENUM ('pending','available','used','void'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
