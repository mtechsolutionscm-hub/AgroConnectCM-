
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='cooperatives' AND policyname='institution_read_all_coops') THEN
    CREATE POLICY institution_read_all_coops ON public.cooperatives
      FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'institution'::public.app_role));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='cooperative_applications' AND policyname='institution_read_all_apps') THEN
    CREATE POLICY institution_read_all_apps ON public.cooperative_applications
      FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'institution'::public.app_role));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='training_modules' AND policyname='institution_read_all_trainings') THEN
    CREATE POLICY institution_read_all_trainings ON public.training_modules
      FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'institution'::public.app_role));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='training_enrollments' AND policyname='institution_read_all_enrollments') THEN
    CREATE POLICY institution_read_all_enrollments ON public.training_enrollments
      FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'institution'::public.app_role));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='focal_points' AND policyname='institution_read_all_focal') THEN
    CREATE POLICY institution_read_all_focal ON public.focal_points
      FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'institution'::public.app_role));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='market_prices' AND policyname='institution_read_all_prices') THEN
    CREATE POLICY institution_read_all_prices ON public.market_prices
      FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'institution'::public.app_role));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='cooperative_members' AND policyname='institution_read_all_members') THEN
    CREATE POLICY institution_read_all_members ON public.cooperative_members
      FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'institution'::public.app_role));
  END IF;
END$$;

CREATE OR REPLACE FUNCTION public.institution_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT (private.has_role(auth.uid(), 'institution'::public.app_role)
       OR private.has_role(auth.uid(), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'Accès réservé aux institutions';
  END IF;

  SELECT jsonb_build_object(
    'coops_total', (SELECT count(*) FROM public.cooperatives),
    'coops_by_region', (
      SELECT COALESCE(jsonb_object_agg(region, cnt), '{}'::jsonb) FROM (
        SELECT COALESCE(region, 'Non précisé') AS region, count(*)::int AS cnt
        FROM public.cooperatives GROUP BY 1
      ) s
    ),
    'apps_pending', (SELECT count(*) FROM public.cooperative_applications WHERE status='pending'),
    'apps_approved', (SELECT count(*) FROM public.cooperative_applications WHERE status='approved'),
    'apps_rejected', (SELECT count(*) FROM public.cooperative_applications WHERE status='rejected'),
    'members_total', (SELECT count(*) FROM public.cooperative_members WHERE removed_at IS NULL),
    'trainings_published', (SELECT count(*) FROM public.training_modules WHERE is_published),
    'enrollments_total', (SELECT count(*) FROM public.training_enrollments),
    'enrollments_completed', (SELECT count(*) FROM public.training_enrollments WHERE completed_at IS NOT NULL),
    'focal_points_active', (SELECT count(*) FROM public.focal_points WHERE active)
  ) INTO result;

  RETURN result;
END
$$;

REVOKE ALL ON FUNCTION public.institution_overview() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.institution_overview() FROM anon;
GRANT EXECUTE ON FUNCTION public.institution_overview() TO authenticated;
