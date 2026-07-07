
DROP POLICY IF EXISTS "order items read" ON public.order_items;
CREATE POLICY "order items read" ON public.order_items
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    LEFT JOIN public.delivery_agencies da ON da.id = o.delivery_agency_id
    WHERE o.id = order_items.order_id
      AND (
        o.buyer_id = auth.uid()
        OR private.has_role(auth.uid(), 'admin'::app_role)
        OR EXISTS (SELECT 1 FROM public.listings l WHERE l.id = order_items.listing_id AND l.seller_id = auth.uid())
        OR (da.owner_id = auth.uid())
      )
  )
);

DROP POLICY IF EXISTS "profiles read order parties" ON public.profiles;
CREATE POLICY "profiles read order parties"
ON public.profiles
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.orders o
    LEFT JOIN public.delivery_agencies da ON da.id = o.delivery_agency_id
    WHERE (o.buyer_id = profiles.id OR o.seller_id = profiles.id)
      AND (
        o.buyer_id = auth.uid()
        OR o.seller_id = auth.uid()
        OR da.owner_id = auth.uid()
        OR private.has_role(auth.uid(), 'admin'::app_role)
      )
  )
);
