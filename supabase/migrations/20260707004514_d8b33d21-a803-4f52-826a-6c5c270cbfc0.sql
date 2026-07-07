ALTER TABLE public.cooperatives
  ADD COLUMN IF NOT EXISTS entity_type text NOT NULL DEFAULT 'cooperative'
  CHECK (entity_type IN ('cooperative','gic','association'));

CREATE INDEX IF NOT EXISTS cooperatives_entity_type_idx ON public.cooperatives(entity_type);