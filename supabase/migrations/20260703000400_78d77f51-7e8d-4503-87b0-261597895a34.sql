-- Table pour stocker le code de livraison en clair, visible uniquement par l'acheteur
CREATE TABLE IF NOT EXISTS public.order_delivery_codes (
  order_id UUID PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.order_delivery_codes TO authenticated;
GRANT ALL ON public.order_delivery_codes TO service_role;

ALTER TABLE public.order_delivery_codes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "buyer reads own delivery code"
  ON public.order_delivery_codes
  FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_delivery_codes.order_id
      AND o.buyer_id = auth.uid()
  ));