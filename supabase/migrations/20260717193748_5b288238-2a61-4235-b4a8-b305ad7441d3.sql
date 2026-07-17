
CREATE POLICY "members update officer"
  ON public.cooperative_members FOR UPDATE TO authenticated
  USING (public.is_coop_officer(auth.uid(), cooperative_id) OR private.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.is_coop_officer(auth.uid(), cooperative_id) OR private.has_role(auth.uid(), 'admin'::app_role));
