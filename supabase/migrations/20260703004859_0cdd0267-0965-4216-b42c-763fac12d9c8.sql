
ALTER TABLE public.cooperatives
  ADD COLUMN IF NOT EXISTS department text,
  ADD COLUMN IF NOT EXISTS commune text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS filieres text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.delivery_agencies
  ADD COLUMN IF NOT EXISTS vehicle_type text,
  ADD COLUMN IF NOT EXISTS capacity_kg integer,
  ADD COLUMN IF NOT EXISTS availability text NOT NULL DEFAULT 'Disponible',
  ADD COLUMN IF NOT EXISTS fare_label text;
