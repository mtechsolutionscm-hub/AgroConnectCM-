
-- Extend focal_points
ALTER TABLE public.focal_points
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS notes text;

-- Updated-at trigger (reuses public.set_updated_at)
DROP TRIGGER IF EXISTS focal_points_set_updated_at ON public.focal_points;
CREATE TRIGGER focal_points_set_updated_at
  BEFORE UPDATE ON public.focal_points
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Audit log
CREATE TABLE IF NOT EXISTS public.focal_points_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  focal_point_id uuid,
  action text NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
  actor_id uuid,
  old_row jsonb,
  new_row jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.focal_points_audit TO authenticated;
GRANT ALL ON public.focal_points_audit TO service_role;

ALTER TABLE public.focal_points_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "fp audit admin read" ON public.focal_points_audit;
CREATE POLICY "fp audit admin read"
  ON public.focal_points_audit FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::public.app_role));

-- Audit trigger function
CREATE OR REPLACE FUNCTION public.log_focal_points_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.focal_points_audit(focal_point_id, action, actor_id, new_row)
    VALUES (NEW.id, 'INSERT', auth.uid(), to_jsonb(NEW));
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.focal_points_audit(focal_point_id, action, actor_id, old_row, new_row)
    VALUES (NEW.id, 'UPDATE', auth.uid(), to_jsonb(OLD), to_jsonb(NEW));
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.focal_points_audit(focal_point_id, action, actor_id, old_row)
    VALUES (OLD.id, 'DELETE', auth.uid(), to_jsonb(OLD));
    RETURN OLD;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS focal_points_audit_trg ON public.focal_points;
CREATE TRIGGER focal_points_audit_trg
  AFTER INSERT OR UPDATE OR DELETE ON public.focal_points
  FOR EACH ROW EXECUTE FUNCTION public.log_focal_points_changes();
