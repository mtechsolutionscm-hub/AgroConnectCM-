ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS min_order_qty integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS price_tiers jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE public.rfqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL,
  title text NOT NULL,
  category text,
  quantity numeric NOT NULL DEFAULT 1,
  unit text NOT NULL DEFAULT 'kg',
  target_price_cfa integer,
  region text,
  deadline date,
  details text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.rfqs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rfqs TO authenticated;
GRANT ALL ON public.rfqs TO service_role;
ALTER TABLE public.rfqs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rfqs read open or own" ON public.rfqs FOR SELECT TO anon, authenticated
  USING (status = 'open' OR buyer_id = auth.uid());
CREATE POLICY "rfqs insert own" ON public.rfqs FOR INSERT TO authenticated WITH CHECK (buyer_id = auth.uid());
CREATE POLICY "rfqs update own" ON public.rfqs FOR UPDATE TO authenticated USING (buyer_id = auth.uid()) WITH CHECK (buyer_id = auth.uid());
CREATE POLICY "rfqs delete own" ON public.rfqs FOR DELETE TO authenticated USING (buyer_id = auth.uid());

CREATE TABLE public.rfq_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rfq_id uuid NOT NULL REFERENCES public.rfqs(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL,
  price_cfa integer NOT NULL,
  message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rfq_id, seller_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rfq_quotes TO authenticated;
GRANT ALL ON public.rfq_quotes TO service_role;
ALTER TABLE public.rfq_quotes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "quotes read seller or buyer" ON public.rfq_quotes FOR SELECT TO authenticated
  USING (seller_id = auth.uid() OR EXISTS (SELECT 1 FROM public.rfqs r WHERE r.id = rfq_id AND r.buyer_id = auth.uid()));
CREATE POLICY "quotes insert seller" ON public.rfq_quotes FOR INSERT TO authenticated
  WITH CHECK (seller_id = auth.uid() AND EXISTS (SELECT 1 FROM public.rfqs r WHERE r.id = rfq_id AND r.status = 'open' AND r.buyer_id <> auth.uid()));
CREATE POLICY "quotes update own" ON public.rfq_quotes FOR UPDATE TO authenticated USING (seller_id = auth.uid()) WITH CHECK (seller_id = auth.uid());
CREATE POLICY "quotes delete own" ON public.rfq_quotes FOR DELETE TO authenticated USING (seller_id = auth.uid());