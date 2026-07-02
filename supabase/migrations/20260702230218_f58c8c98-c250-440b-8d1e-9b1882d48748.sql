
DROP POLICY IF EXISTS "orders read" ON public.orders;
DROP POLICY IF EXISTS "orders update" ON public.orders;
DROP POLICY IF EXISTS "orders_seller_read" ON public.orders;
DROP POLICY IF EXISTS "orders_agent_read" ON public.orders;

CREATE POLICY "orders read" ON public.orders FOR SELECT USING (
  buyer_id = auth.uid()
  OR seller_id = auth.uid()
  OR private.has_role(auth.uid(), 'admin'::app_role)
  OR (delivery_agency_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.delivery_agencies da
    WHERE da.id = orders.delivery_agency_id AND da.owner_id = auth.uid()
  ))
);

CREATE POLICY "orders update" ON public.orders FOR UPDATE USING (
  buyer_id = auth.uid()
  OR seller_id = auth.uid()
  OR private.has_role(auth.uid(), 'admin'::app_role)
  OR (delivery_agency_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.delivery_agencies da
    WHERE da.id = orders.delivery_agency_id AND da.owner_id = auth.uid()
  ))
);
