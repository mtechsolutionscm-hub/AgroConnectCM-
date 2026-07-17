
-- 1) Rôles internes coop
DO $$ BEGIN
  CREATE TYPE public.coop_role AS ENUM ('president','treasurer','secretary','member');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.cooperative_members
  ADD COLUMN IF NOT EXISTS role public.coop_role NOT NULL DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS removed_reason TEXT;

-- Bootstrap: le owner devient président
INSERT INTO public.cooperative_members (cooperative_id, user_id, role)
SELECT c.id, c.owner_id, 'president'::public.coop_role
FROM public.cooperatives c
ON CONFLICT (cooperative_id, user_id) DO UPDATE
  SET role = 'president';

-- 2) Helper : est-ce un officer (président/trésorier/secrétaire) ou owner
CREATE OR REPLACE FUNCTION public.is_coop_officer(_user uuid, _coop uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.cooperative_members
    WHERE cooperative_id = _coop AND user_id = _user
      AND removed_at IS NULL
      AND role IN ('president','treasurer','secretary')
  ) OR EXISTS (
    SELECT 1 FROM public.cooperatives WHERE id = _coop AND owner_id = _user
  );
$$;

CREATE OR REPLACE FUNCTION public.coop_member_role(_user uuid, _coop uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT role::text FROM public.cooperative_members
   WHERE cooperative_id = _coop AND user_id = _user AND removed_at IS NULL
   LIMIT 1;
$$;

-- 3) Nouvelles catégories wallet_tx_category
DO $$ BEGIN
  ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'coop_contribution';
EXCEPTION WHEN others THEN NULL; END $$;
DO $$ BEGIN
  ALTER TYPE public.wallet_tx_category ADD VALUE IF NOT EXISTS 'coop_distribution';
EXCEPTION WHEN others THEN NULL; END $$;

-- 4) Cotisations
CREATE TABLE IF NOT EXISTS public.coop_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_fcfa BIGINT NOT NULL CHECK (amount_fcfa > 0),
  note TEXT,
  wallet_tx_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_coop_contrib_coop ON public.coop_contributions(cooperative_id);
CREATE INDEX IF NOT EXISTS idx_coop_contrib_member ON public.coop_contributions(member_id);

GRANT SELECT, INSERT ON public.coop_contributions TO authenticated;
GRANT ALL ON public.coop_contributions TO service_role;
ALTER TABLE public.coop_contributions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "coop_contrib read members"
  ON public.coop_contributions FOR SELECT TO authenticated
  USING (public.is_coop_member(auth.uid(), cooperative_id) OR private.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "coop_contrib insert self"
  ON public.coop_contributions FOR INSERT TO authenticated
  WITH CHECK (member_id = auth.uid() AND public.is_coop_member(auth.uid(), cooperative_id));

-- 5) Distributions
CREATE TABLE IF NOT EXISTS public.coop_distributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives(id) ON DELETE CASCADE,
  initiated_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  total_amount_fcfa BIGINT NOT NULL CHECK (total_amount_fcfa > 0),
  method TEXT NOT NULL DEFAULT 'equal' CHECK (method IN ('equal','weighted')),
  status TEXT NOT NULL DEFAULT 'completed',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_coop_distrib_coop ON public.coop_distributions(cooperative_id);

GRANT SELECT, INSERT ON public.coop_distributions TO authenticated;
GRANT ALL ON public.coop_distributions TO service_role;
ALTER TABLE public.coop_distributions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "coop_distrib read members"
  ON public.coop_distributions FOR SELECT TO authenticated
  USING (public.is_coop_member(auth.uid(), cooperative_id) OR private.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "coop_distrib insert officer"
  ON public.coop_distributions FOR INSERT TO authenticated
  WITH CHECK (public.is_coop_officer(auth.uid(), cooperative_id) OR private.has_role(auth.uid(), 'admin'::app_role));

-- 6) Parts de distribution
CREATE TABLE IF NOT EXISTS public.coop_distribution_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  distribution_id UUID NOT NULL REFERENCES public.coop_distributions(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_fcfa BIGINT NOT NULL CHECK (amount_fcfa >= 0),
  wallet_tx_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_coop_shares_distrib ON public.coop_distribution_shares(distribution_id);

GRANT SELECT, INSERT ON public.coop_distribution_shares TO authenticated;
GRANT ALL ON public.coop_distribution_shares TO service_role;
ALTER TABLE public.coop_distribution_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "coop_shares read"
  ON public.coop_distribution_shares FOR SELECT TO authenticated
  USING (
    member_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.coop_distributions d
      WHERE d.id = distribution_id AND public.is_coop_member(auth.uid(), d.cooperative_id)
    )
    OR private.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "coop_shares insert officer"
  ON public.coop_distribution_shares FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.coop_distributions d
      WHERE d.id = distribution_id AND (
        public.is_coop_officer(auth.uid(), d.cooperative_id)
        OR private.has_role(auth.uid(), 'admin'::app_role)
      )
    )
  );

-- 7) Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.coop_contributions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.coop_distributions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.coop_distribution_shares;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cooperative_members;
