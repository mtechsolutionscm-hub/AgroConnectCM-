
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE,
  platform_commission_pct NUMERIC(5,2) NOT NULL DEFAULT 7.00,
  points_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 1.00,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT platform_settings_singleton CHECK (id = TRUE)
);
GRANT SELECT ON public.platform_settings TO authenticated, anon;
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ps_read ON public.platform_settings;
CREATE POLICY ps_read ON public.platform_settings FOR SELECT USING (true);
DROP POLICY IF EXISTS ps_admin_write ON public.platform_settings;
CREATE POLICY ps_admin_write ON public.platform_settings FOR ALL
  USING (private.has_role(auth.uid(),'admin'::public.app_role))
  WITH CHECK (private.has_role(auth.uid(),'admin'::public.app_role));
INSERT INTO public.platform_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.cooperatives ADD COLUMN IF NOT EXISTS commission_pct NUMERIC(5,2) NOT NULL DEFAULT 3.00;

CREATE TABLE IF NOT EXISTS public.delivery_agencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, phone TEXT, region TEXT, zone TEXT,
  base_fee_fcfa INTEGER NOT NULL DEFAULT 500,
  per_km_fee_fcfa INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.delivery_agencies TO authenticated;
GRANT SELECT ON public.delivery_agencies TO anon;
GRANT ALL ON public.delivery_agencies TO service_role;
ALTER TABLE public.delivery_agencies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS da_read_active ON public.delivery_agencies;
CREATE POLICY da_read_active ON public.delivery_agencies FOR SELECT
  USING (is_active OR owner_id = auth.uid() OR private.has_role(auth.uid(),'admin'::public.app_role));
DROP POLICY IF EXISTS da_insert_own ON public.delivery_agencies;
CREATE POLICY da_insert_own ON public.delivery_agencies FOR INSERT WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS da_update_own_or_admin ON public.delivery_agencies;
CREATE POLICY da_update_own_or_admin ON public.delivery_agencies FOR UPDATE
  USING (owner_id = auth.uid() OR private.has_role(auth.uid(),'admin'::public.app_role))
  WITH CHECK (owner_id = auth.uid() OR private.has_role(auth.uid(),'admin'::public.app_role));
DROP TRIGGER IF EXISTS da_updated ON public.delivery_agencies;
CREATE TRIGGER da_updated BEFORE UPDATE ON public.delivery_agencies FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS cooperative_id UUID REFERENCES public.cooperatives(id),
  ADD COLUMN IF NOT EXISTS payment_method public.payment_method,
  ADD COLUMN IF NOT EXISTS delivery_agency_id UUID REFERENCES public.delivery_agencies(id),
  ADD COLUMN IF NOT EXISTS delivery_fee_fcfa INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buyer_pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ;

DROP POLICY IF EXISTS orders_seller_read ON public.orders;
CREATE POLICY orders_seller_read ON public.orders FOR SELECT USING (seller_id = auth.uid());
DROP POLICY IF EXISTS orders_agent_read ON public.orders;
CREATE POLICY orders_agent_read ON public.orders FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.delivery_agencies da WHERE da.id = delivery_agency_id AND da.owner_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.order_escrow (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  subtotal_fcfa INTEGER NOT NULL,
  platform_fee_fcfa INTEGER NOT NULL DEFAULT 0,
  coop_fee_fcfa INTEGER NOT NULL DEFAULT 0,
  delivery_fee_fcfa INTEGER NOT NULL DEFAULT 0,
  seller_net_fcfa INTEGER NOT NULL DEFAULT 0,
  cooperative_id UUID REFERENCES public.cooperatives(id),
  agency_id UUID REFERENCES public.delivery_agencies(id),
  status public.escrow_status NOT NULL DEFAULT 'held',
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.order_escrow TO authenticated;
GRANT ALL ON public.order_escrow TO service_role;
ALTER TABLE public.order_escrow ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS esc_read ON public.order_escrow;
CREATE POLICY esc_read ON public.order_escrow FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (
    o.buyer_id = auth.uid() OR o.seller_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.delivery_agencies da WHERE da.id = order_escrow.agency_id AND da.owner_id = auth.uid())
    OR private.has_role(auth.uid(),'admin'::public.app_role)
  ))
);

CREATE TABLE IF NOT EXISTS public.order_signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  role public.signature_role NOT NULL,
  signer_id UUID NOT NULL REFERENCES auth.users(id),
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT,
  UNIQUE (order_id, role)
);
GRANT SELECT, INSERT ON public.order_signatures TO authenticated;
GRANT ALL ON public.order_signatures TO service_role;
ALTER TABLE public.order_signatures ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sig_read ON public.order_signatures;
CREATE POLICY sig_read ON public.order_signatures FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (
    o.buyer_id = auth.uid() OR o.seller_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.delivery_agencies da WHERE da.id = o.delivery_agency_id AND da.owner_id = auth.uid())
    OR private.has_role(auth.uid(),'admin'::public.app_role)
  ))
);
DROP POLICY IF EXISTS sig_insert ON public.order_signatures;
CREATE POLICY sig_insert ON public.order_signatures FOR INSERT WITH CHECK (signer_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.point_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  direction public.point_direction NOT NULL,
  points INTEGER NOT NULL CHECK (points > 0),
  status public.point_status NOT NULL DEFAULT 'pending',
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS point_ledger_user_status_idx ON public.point_ledger(user_id, status);
GRANT SELECT ON public.point_ledger TO authenticated;
GRANT ALL ON public.point_ledger TO service_role;
ALTER TABLE public.point_ledger ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pl_read_own ON public.point_ledger;
CREATE POLICY pl_read_own ON public.point_ledger FOR SELECT
  USING (user_id = auth.uid() OR private.has_role(auth.uid(),'admin'::public.app_role));

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS delivery_pin_hash TEXT;

INSERT INTO public.wallets (owner_kind, owner_id, kind, label)
VALUES ('platform', '00000000-0000-0000-0000-000000000001'::uuid, 'general', 'Plateforme')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.settle_order(_order_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE esc RECORD; ord RECORD; seller_sales_wallet UUID; agency_sales_wallet UUID;
BEGIN
  SELECT * INTO esc FROM public.order_escrow WHERE order_id = _order_id FOR UPDATE;
  IF esc IS NULL OR esc.status <> 'held' THEN RETURN; END IF;
  SELECT * INTO ord FROM public.orders WHERE id = _order_id FOR UPDATE;

  IF ord.seller_id IS NOT NULL AND esc.seller_net_fcfa > 0 THEN
    SELECT id INTO seller_sales_wallet FROM public.wallets
      WHERE owner_kind='user' AND owner_id=ord.seller_id AND kind='sales' LIMIT 1;
    IF seller_sales_wallet IS NOT NULL THEN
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

CREATE OR REPLACE FUNCTION public.check_dual_signature()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE cnt INTEGER;
BEGIN
  SELECT COUNT(DISTINCT role) INTO cnt FROM public.order_signatures WHERE order_id = NEW.order_id;
  IF cnt >= 2 THEN
    PERFORM public.settle_order(NEW.order_id);
  ELSIF NEW.role='agent' THEN
    UPDATE public.orders SET status='delivered_by_agent', delivered_at=now()
      WHERE id=NEW.order_id AND status IN ('paid','shipped');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_dual_sig ON public.order_signatures;
CREATE TRIGGER trg_dual_sig AFTER INSERT ON public.order_signatures
  FOR EACH ROW EXECUTE FUNCTION public.check_dual_signature();

CREATE OR REPLACE FUNCTION public.available_points(_user UUID)
RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(SUM(CASE WHEN direction='earn' AND status='available' THEN points
                           WHEN direction='redeem' THEN -points ELSE 0 END), 0)::INTEGER
  FROM public.point_ledger WHERE user_id = _user;
$$;

REVOKE EXECUTE ON FUNCTION public.settle_order(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_dual_signature() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.available_points(UUID) TO authenticated;
