CREATE POLICY "no direct access" ON public.coop_credentials
  FOR ALL TO authenticated, anon USING (false) WITH CHECK (false);

CREATE POLICY "no direct access" ON public.coop_sessions
  FOR ALL TO authenticated, anon USING (false) WITH CHECK (false);