DROP POLICY IF EXISTS "members read own or same coop" ON public.cooperative_members;
CREATE POLICY "members read own or same coop" ON public.cooperative_members
FOR SELECT USING (
  user_id = auth.uid()
  OR public.is_coop_member(auth.uid(), cooperative_id)
);