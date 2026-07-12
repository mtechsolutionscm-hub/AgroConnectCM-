
-- 1. General ledger (immutable, double-entry)
CREATE TABLE IF NOT EXISTS public.general_ledger (
  id BIGSERIAL PRIMARY KEY,
  entry_group UUID NOT NULL DEFAULT gen_random_uuid(),
  wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
  account TEXT NOT NULL,             -- e.g. 'wallet:user:<uuid>:general', 'platform:commission', 'escrow'
  debit_fcfa BIGINT NOT NULL DEFAULT 0 CHECK (debit_fcfa >= 0),
  credit_fcfa BIGINT NOT NULL DEFAULT 0 CHECK (credit_fcfa >= 0),
  category TEXT NOT NULL,
  description TEXT,
  related_order_id UUID,
  related_tx_id UUID REFERENCES public.wallet_transactions(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((debit_fcfa > 0 AND credit_fcfa = 0) OR (credit_fcfa > 0 AND debit_fcfa = 0))
);

CREATE INDEX IF NOT EXISTS idx_ledger_wallet ON public.general_ledger(wallet_id);
CREATE INDEX IF NOT EXISTS idx_ledger_order ON public.general_ledger(related_order_id);
CREATE INDEX IF NOT EXISTS idx_ledger_group ON public.general_ledger(entry_group);
CREATE INDEX IF NOT EXISTS idx_ledger_created ON public.general_ledger(created_at DESC);

GRANT SELECT ON public.general_ledger TO authenticated;
GRANT ALL ON public.general_ledger TO service_role;

ALTER TABLE public.general_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ledger_read_own_or_admin" ON public.general_ledger
  FOR SELECT TO authenticated
  USING (
    private.has_role(auth.uid(), 'admin'::app_role)
    OR (wallet_id IS NOT NULL AND public.can_access_wallet(auth.uid(), wallet_id))
  );

-- Prevent updates / deletes (immutable ledger)
REVOKE UPDATE, DELETE ON public.general_ledger FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.ledger_forbid_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'general_ledger is immutable';
END $$;

DROP TRIGGER IF EXISTS trg_ledger_no_update ON public.general_ledger;
CREATE TRIGGER trg_ledger_no_update BEFORE UPDATE OR DELETE ON public.general_ledger
  FOR EACH ROW EXECUTE FUNCTION public.ledger_forbid_change();

-- 2. Auto-post to ledger when a wallet_transactions becomes completed
CREATE OR REPLACE FUNCTION public.post_wallet_tx_to_ledger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  wal RECORD;
  account_name TEXT;
  counter_account TEXT;
  grp UUID := gen_random_uuid();
  should_post BOOLEAN := false;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'completed' THEN should_post := true; END IF;
  IF TG_OP = 'UPDATE' AND NEW.status = 'completed' AND OLD.status <> 'completed' THEN should_post := true; END IF;
  IF NOT should_post THEN RETURN NEW; END IF;

  -- Skip if ledger already has this tx (idempotency)
  IF EXISTS (SELECT 1 FROM public.general_ledger WHERE related_tx_id = NEW.id) THEN
    RETURN NEW;
  END IF;

  SELECT * INTO wal FROM public.wallets WHERE id = NEW.wallet_id;
  account_name := 'wallet:' || wal.owner_kind::text || ':' || wal.owner_id::text || ':' || wal.kind::text;

  -- Determine counter-account by category
  counter_account := CASE NEW.category::text
    WHEN 'topup' THEN 'external:momo'
    WHEN 'withdrawal' THEN 'external:momo'
    WHEN 'commission' THEN 'income:commission'
    WHEN 'commission_refund' THEN 'income:commission'
    WHEN 'commission_owed' THEN 'receivable:commission'
    WHEN 'escrow_release' THEN 'liability:escrow'
    WHEN 'delivery_fee' THEN 'liability:escrow'
    WHEN 'refund' THEN 'liability:escrow'
    WHEN 'purchase' THEN 'liability:escrow'
    WHEN 'transfer' THEN COALESCE('wallet:' || NEW.related_wallet_id::text, 'internal:transfer')
    ELSE 'system:' || NEW.category::text
  END;

  IF NEW.direction = 'credit' THEN
    -- Wallet gains → debit wallet asset, credit counter
    INSERT INTO public.general_ledger(entry_group, wallet_id, account, debit_fcfa, credit_fcfa, category, description, related_order_id, related_tx_id, metadata)
    VALUES (grp, NEW.wallet_id, account_name, NEW.amount_fcfa, 0, NEW.category::text, NEW.description, NEW.related_order_id, NEW.id, COALESCE(NEW.metadata, '{}'::jsonb));
    INSERT INTO public.general_ledger(entry_group, wallet_id, account, debit_fcfa, credit_fcfa, category, description, related_order_id, related_tx_id, metadata)
    VALUES (grp, NULL, counter_account, 0, NEW.amount_fcfa, NEW.category::text, NEW.description, NEW.related_order_id, NEW.id, COALESCE(NEW.metadata, '{}'::jsonb));
  ELSE
    -- Debit direction: wallet loses → credit wallet, debit counter
    INSERT INTO public.general_ledger(entry_group, wallet_id, account, debit_fcfa, credit_fcfa, category, description, related_order_id, related_tx_id, metadata)
    VALUES (grp, NEW.wallet_id, account_name, 0, NEW.amount_fcfa, NEW.category::text, NEW.description, NEW.related_order_id, NEW.id, COALESCE(NEW.metadata, '{}'::jsonb));
    INSERT INTO public.general_ledger(entry_group, wallet_id, account, debit_fcfa, credit_fcfa, category, description, related_order_id, related_tx_id, metadata)
    VALUES (grp, NULL, counter_account, NEW.amount_fcfa, 0, NEW.category::text, NEW.description, NEW.related_order_id, NEW.id, COALESCE(NEW.metadata, '{}'::jsonb));
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_wtx_to_ledger ON public.wallet_transactions;
CREATE TRIGGER trg_wtx_to_ledger AFTER INSERT OR UPDATE ON public.wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.post_wallet_tx_to_ledger();

-- Backfill ledger with existing completed transactions
INSERT INTO public.general_ledger(entry_group, wallet_id, account, debit_fcfa, credit_fcfa, category, description, related_order_id, related_tx_id, metadata)
SELECT
  gen_random_uuid(),
  wt.wallet_id,
  'wallet:' || w.owner_kind::text || ':' || w.owner_id::text || ':' || w.kind::text,
  CASE WHEN wt.direction = 'credit' THEN wt.amount_fcfa ELSE 0 END,
  CASE WHEN wt.direction = 'debit'  THEN wt.amount_fcfa ELSE 0 END,
  wt.category::text, wt.description, wt.related_order_id, wt.id, COALESCE(wt.metadata,'{}'::jsonb)
FROM public.wallet_transactions wt
JOIN public.wallets w ON w.id = wt.wallet_id
WHERE wt.status = 'completed'
  AND NOT EXISTS (SELECT 1 FROM public.general_ledger gl WHERE gl.related_tx_id = wt.id);

-- 3. Reconciliation view
CREATE OR REPLACE VIEW public.v_wallet_reconciliation AS
SELECT
  w.id AS wallet_id,
  w.owner_kind,
  w.owner_id,
  w.kind,
  w.label,
  w.balance_fcfa AS wallet_balance,
  COALESCE(SUM(gl.debit_fcfa) - SUM(gl.credit_fcfa), 0)::BIGINT AS ledger_balance,
  (w.balance_fcfa - COALESCE(SUM(gl.debit_fcfa) - SUM(gl.credit_fcfa), 0))::BIGINT AS delta
FROM public.wallets w
LEFT JOIN public.general_ledger gl ON gl.wallet_id = w.id
GROUP BY w.id;

GRANT SELECT ON public.v_wallet_reconciliation TO authenticated;

-- 4. Payout requests
DO $$ BEGIN
  CREATE TYPE public.payout_status AS ENUM ('pending','approved','processing','paid','rejected','failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.payout_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
  amount_fcfa BIGINT NOT NULL CHECK (amount_fcfa > 0),
  channel TEXT NOT NULL CHECK (channel IN ('cm.mtn','cm.orange')),
  phone TEXT NOT NULL,
  status public.payout_status NOT NULL DEFAULT 'pending',
  admin_note TEXT,
  provider TEXT,
  provider_ref TEXT,
  hold_tx_id UUID REFERENCES public.wallet_transactions(id) ON DELETE SET NULL,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payout_user ON public.payout_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_payout_status ON public.payout_requests(status);

GRANT SELECT, INSERT ON public.payout_requests TO authenticated;
GRANT ALL ON public.payout_requests TO service_role;

ALTER TABLE public.payout_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "payout_select_own_or_admin" ON public.payout_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "payout_insert_own" ON public.payout_requests
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.can_access_wallet(auth.uid(), wallet_id));

CREATE POLICY "payout_admin_update" ON public.payout_requests
  FOR UPDATE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER trg_payout_updated_at BEFORE UPDATE ON public.payout_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Allow admins to also insert payout wallet_transactions on behalf of users
-- (already covered by admin bypass in wtx_insert policy)
