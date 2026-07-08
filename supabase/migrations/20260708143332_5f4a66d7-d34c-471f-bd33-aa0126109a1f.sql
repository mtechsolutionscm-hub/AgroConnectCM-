
-- 1. Listings: poids unitaire + fiche élevage
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(10,3) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS livestock_details JSONB;

-- 2. Orders: poids total (utilisé pour calculer les frais)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS total_weight_kg NUMERIC(10,3) NOT NULL DEFAULT 0;

-- 3. Delivery agencies: grille de paliers de poids
--    Shape: [{"max_kg": 5, "fee_fcfa": 1000}, {"max_kg": 20, "fee_fcfa": 2000}, ...]
ALTER TABLE public.delivery_agencies
  ADD COLUMN IF NOT EXISTS fee_tiers JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 4. Permettre aux transporteurs (agence active) de réclamer une commande sans agence
--    - RLS: UPDATE orders si delivery_agency_id IS NULL et transporter possède une agence active
CREATE POLICY "orders.claim.transporter" ON public.orders
  FOR UPDATE TO authenticated
  USING (
    delivery_agency_id IS NULL
    AND status IN ('paid','shipped')
    AND EXISTS (
      SELECT 1 FROM public.delivery_agencies da
      WHERE da.owner_id = auth.uid() AND da.is_active = true
    )
  )
  WITH CHECK (
    status IN ('paid','shipped')
    AND EXISTS (
      SELECT 1 FROM public.delivery_agencies da
      WHERE da.id = delivery_agency_id
        AND da.owner_id = auth.uid()
        AND da.is_active = true
    )
  );
