DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'agency_approval_status') THEN
    CREATE TYPE public.agency_approval_status AS ENUM ('pending','approved','rejected');
  END IF;
END $$;

ALTER TABLE public.delivery_agencies
  ADD COLUMN IF NOT EXISTS approval_status public.agency_approval_status NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS admin_note text,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid;

UPDATE public.delivery_agencies
  SET approval_status = 'approved', reviewed_at = COALESCE(reviewed_at, now())
  WHERE approval_status = 'pending' AND is_active = true;