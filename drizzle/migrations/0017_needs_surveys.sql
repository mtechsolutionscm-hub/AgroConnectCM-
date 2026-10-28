CREATE TABLE public.needs_surveys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  submitted_by uuid,
  agent text, survey_date date, region text, locality text,
  profile text NOT NULL CHECK (profile IN ('producteur','transformateur','consommateur')),
  q1 text, q2 text, q3 text, q4 text, q5 text,
  choices text[] NOT NULL DEFAULT '{}', choice_other text,
  full_name text NOT NULL, organization text, phone text NOT NULL, whatsapp text, other_phone text,
  preferred_contact text, activity text, consent boolean NOT NULL DEFAULT false
);
GRANT INSERT ON public.needs_surveys TO anon, authenticated;
GRANT SELECT, DELETE ON public.needs_surveys TO authenticated;
GRANT ALL ON public.needs_surveys TO service_role;
ALTER TABLE public.needs_surveys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "survey insert" ON public.needs_surveys FOR INSERT TO anon, authenticated
  WITH CHECK (length(full_name) BETWEEN 2 AND 150 AND length(phone) BETWEEN 6 AND 30 AND coalesce(length(q1),0)+coalesce(length(q2),0)+coalesce(length(q3),0)+coalesce(length(q4),0)+coalesce(length(q5),0) < 10000);
CREATE POLICY "survey admin read" ON public.needs_surveys FOR SELECT TO authenticated USING (private.has_role(auth.uid(),'admin'));
CREATE POLICY "survey admin delete" ON public.needs_surveys FOR DELETE TO authenticated USING (private.has_role(auth.uid(),'admin'));