DROP POLICY IF EXISTS institution_read_all_apps ON public.cooperative_applications;

CREATE OR REPLACE FUNCTION public.institution_applications()
RETURNS TABLE (
  id uuid,
  legal_name text,
  entity_type text,
  region text,
  department text,
  commune text,
  filieres text[],
  member_count integer,
  representative_name text,
  representative_phone text,
  representative_email text,
  status text,
  reviewed_at timestamptz,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id, a.legal_name, a.entity_type, a.region, a.department, a.commune,
         a.filieres, a.member_count, a.representative_name, a.representative_phone,
         a.representative_email, a.status, a.reviewed_at, a.created_at
  FROM public.cooperative_applications a
  WHERE private.has_role(auth.uid(), 'institution'::app_role) OR private.has_role(auth.uid(), 'admin'::app_role)
  ORDER BY a.created_at DESC
  LIMIT 500;
$$;

REVOKE ALL ON FUNCTION public.institution_applications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.institution_applications() TO authenticated;