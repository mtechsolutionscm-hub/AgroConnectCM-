-- Hiérarchie administrative des comptes institutionnels (MINADER et apparentés)
ALTER TABLE public.institution_members
  ADD COLUMN IF NOT EXISTS hierarchy_level text NOT NULL DEFAULT 'national',
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS region text,
  ADD COLUMN IF NOT EXISTS department text,
  ADD COLUMN IF NOT EXISTS parent_member_id uuid REFERENCES public.institution_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS institution_members_parent_idx ON public.institution_members(parent_member_id);
CREATE INDEX IF NOT EXISTS institution_members_inst_level_idx ON public.institution_members(institution_id, hierarchy_level);

-- Validation du niveau hiérarchique par trigger (pas de CHECK figé)
CREATE OR REPLACE FUNCTION public.validate_institution_member_level()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.hierarchy_level NOT IN ('national','regional','departmental','local') THEN
    RAISE EXCEPTION 'Niveau hiérarchique invalide: %', NEW.hierarchy_level;
  END IF;
  IF NEW.hierarchy_level IN ('regional','departmental','local') AND coalesce(NEW.region,'') = '' THEN
    RAISE EXCEPTION 'La région est obligatoire pour le niveau %', NEW.hierarchy_level;
  END IF;
  IF NEW.hierarchy_level IN ('departmental','local') AND coalesce(NEW.department,'') = '' THEN
    RAISE EXCEPTION 'Le département est obligatoire pour le niveau %', NEW.hierarchy_level;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_institution_member_level ON public.institution_members;
CREATE TRIGGER trg_validate_institution_member_level
  BEFORE INSERT OR UPDATE ON public.institution_members
  FOR EACH ROW EXECUTE FUNCTION public.validate_institution_member_level();

-- Les membres d'une institution peuvent consulter l'organigramme de leur institution
DROP POLICY IF EXISTS "Institution members read own institution roster" ON public.institution_members;
CREATE POLICY "Institution members read own institution roster"
ON public.institution_members
FOR SELECT
TO authenticated
USING (public.is_institution_member(auth.uid(), institution_id));

GRANT SELECT ON public.institution_members TO authenticated;
GRANT ALL ON public.institution_members TO service_role;