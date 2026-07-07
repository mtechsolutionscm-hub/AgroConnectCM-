
-- Permettre à tout transporteur de voir les commandes actives de la plateforme
CREATE POLICY "orders read transporters"
ON public.orders
FOR SELECT
TO authenticated
USING (
  status IN ('paid','shipped','delivered_by_agent')
  AND private.has_role(auth.uid(), 'transporter'::app_role)
);

-- Idem : leur permettre de voir les articles de ces commandes actives
CREATE POLICY "order items read transporters"
ON public.order_items
FOR SELECT
TO authenticated
USING (
  private.has_role(auth.uid(), 'transporter'::app_role)
  AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_items.order_id
      AND o.status IN ('paid','shipped','delivered_by_agent')
  )
);

-- Idem : leur permettre de voir nom/téléphone de l'acheteur et du vendeur
CREATE POLICY "profiles read for transporters"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  private.has_role(auth.uid(), 'transporter'::app_role)
  AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE (o.buyer_id = profiles.id OR o.seller_id = profiles.id)
      AND o.status IN ('paid','shipped','delivered_by_agent')
  )
);
