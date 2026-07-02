DROP POLICY IF EXISTS da_insert_own ON public.delivery_agencies;
CREATE POLICY da_insert_own ON public.delivery_agencies
FOR INSERT TO authenticated
WITH CHECK (
  owner_id = auth.uid()
  AND (
    private.has_role(auth.uid(), 'transporter'::app_role)
    OR private.has_role(auth.uid(), 'admin'::app_role)
  )
);