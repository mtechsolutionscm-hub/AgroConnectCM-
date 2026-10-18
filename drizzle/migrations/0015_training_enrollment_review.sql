ALTER TABLE public.training_enrollments
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS review_note text,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid;

ALTER TABLE public.training_enrollments
  ADD CONSTRAINT training_enrollments_status_check
  CHECK (status IN ('pending','approved','rejected'));

DROP POLICY IF EXISTS "admins manage enrollments" ON public.training_enrollments;
CREATE POLICY "admins manage enrollments" ON public.training_enrollments
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));