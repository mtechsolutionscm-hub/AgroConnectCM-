CREATE TABLE IF NOT EXISTS public.delivery_locations (
  order_id UUID PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  accuracy_m DOUBLE PRECISION,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.delivery_locations TO authenticated;
GRANT ALL ON public.delivery_locations TO service_role;

ALTER TABLE public.delivery_locations ENABLE ROW LEVEL SECURITY;

-- Agent (owner of the assigned delivery_agency) may write their own order rows
CREATE POLICY "dl_agent_write" ON public.delivery_locations
FOR ALL TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.orders o
    JOIN public.delivery_agencies da ON da.id = o.delivery_agency_id
    WHERE o.id = delivery_locations.order_id AND da.owner_id = auth.uid())
)
WITH CHECK (
  agent_id = auth.uid()
  AND EXISTS (SELECT 1 FROM public.orders o
    JOIN public.delivery_agencies da ON da.id = o.delivery_agency_id
    WHERE o.id = delivery_locations.order_id AND da.owner_id = auth.uid())
);

-- Buyer / seller / admin can read location for their order
CREATE POLICY "dl_stakeholder_read" ON public.delivery_locations
FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.orders o
    WHERE o.id = delivery_locations.order_id
    AND (o.buyer_id = auth.uid() OR o.seller_id = auth.uid() OR private.has_role(auth.uid(),'admin'::app_role)))
);

ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_locations;
ALTER TABLE public.delivery_locations REPLICA IDENTITY FULL;