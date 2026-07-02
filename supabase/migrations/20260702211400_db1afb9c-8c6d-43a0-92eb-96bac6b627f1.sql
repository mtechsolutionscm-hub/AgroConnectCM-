
-- 1) Private schema + relocated has_role
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated, anon, service_role;

CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, anon, service_role;

-- 2) Rewrite all policies referencing has_role() to use private.has_role()
DO $$
DECLARE r record; new_qual text; new_check text; using_clause text; check_clause text;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname, cmd, qual, with_check, roles
           FROM pg_policies
           WHERE schemaname='public'
             AND (qual LIKE '%has_role(%' OR with_check LIKE '%has_role(%')
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
    new_qual := replace(coalesce(r.qual, ''), 'has_role(', 'private.has_role(');
    new_check := replace(coalesce(r.with_check, ''), 'has_role(', 'private.has_role(');
    using_clause := CASE WHEN r.qual IS NOT NULL THEN ' USING (' || new_qual || ')' ELSE '' END;
    check_clause := CASE WHEN r.with_check IS NOT NULL THEN ' WITH CHECK (' || new_check || ')' ELSE '' END;
    EXECUTE format('CREATE POLICY %I ON %I.%I FOR %s TO %s%s%s',
      r.policyname, r.schemaname, r.tablename, r.cmd,
      array_to_string(r.roles, ','), using_clause, check_clause);
  END LOOP;
END $$;

-- 3) Drop old public.has_role now no policy references it
DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role);

-- 4) Profiles: remove public read; keep own + admin
DROP POLICY IF EXISTS "profiles read" ON public.profiles;
CREATE POLICY "profiles read own"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);

-- Safe public view (fields safe to share)
DROP VIEW IF EXISTS public.public_profiles;
CREATE VIEW public.public_profiles AS
  SELECT id, full_name, avatar_url, region, country FROM public.profiles;
GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- 5) cooperative_members: restrict SELECT
DROP POLICY IF EXISTS "members read" ON public.cooperative_members;
CREATE POLICY "members read own or same coop"
  ON public.cooperative_members FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.cooperatives c
               WHERE c.id = cooperative_members.cooperative_id AND c.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.cooperative_members m2
               WHERE m2.cooperative_id = cooperative_members.cooperative_id AND m2.user_id = auth.uid())
  );

-- 6) focal_points: drop public read, add self-read; admin/coop-owner policies were rewritten in step 2
DROP POLICY IF EXISTS "fp read" ON public.focal_points;
CREATE POLICY "fp read own"
  ON public.focal_points FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Public view without phone / user_id for listing
DROP VIEW IF EXISTS public.public_focal_points;
CREATE VIEW public.public_focal_points AS
  SELECT id, cooperative_id, region, assigned_producers, active
  FROM public.focal_points WHERE active = true;
GRANT SELECT ON public.public_focal_points TO anon, authenticated;

-- 7) user_roles: drop redundant INSERT-only policy (roles admin manage ALL already covers it)
DROP POLICY IF EXISTS "roles admin write" ON public.user_roles;
