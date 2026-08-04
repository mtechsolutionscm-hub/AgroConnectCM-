ALTER TABLE public.cooperative_applications
  ADD COLUMN IF NOT EXISTS members_roster jsonb NOT NULL DEFAULT '[]'::jsonb;