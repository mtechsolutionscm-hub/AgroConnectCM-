CREATE TABLE public.institutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  acronym text,
  slug text NOT NULL UNIQUE,
  kind text NOT NULL DEFAULT 'ministere',
  description text,
  country text DEFAULT 'Cameroun',
  region text,
  contact_email text,
  contact_phone text,
  logo_url text,
  modules text[] NOT NULL DEFAULT ARRAY['overview','coops','kyc','trainings','focal']::text[],
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.institutions TO authenticated;
GRANT ALL ON public.institutions TO service_role;

ALTER TABLE public.institutions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.institution_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'agent',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, user_id)
);

GRANT SELECT ON public.institution_members TO authenticated;
GRANT ALL ON public.institution_members TO service_role;

ALTER TABLE public.institution_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_institution_member(_user uuid, _institution uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.institution_members
    WHERE user_id = _user AND institution_id = _institution
  )
$$;

GRANT EXECUTE ON FUNCTION public.is_institution_member(uuid, uuid) TO authenticated;

CREATE POLICY "Admins manage institutions" ON public.institutions
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Members read their institution" ON public.institutions
  FOR SELECT TO authenticated
  USING (public.is_institution_member(auth.uid(), id));

CREATE POLICY "Admins manage institution members" ON public.institution_members
  FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users read their memberships" ON public.institution_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE TRIGGER institutions_set_updated_at
  BEFORE UPDATE ON public.institutions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
