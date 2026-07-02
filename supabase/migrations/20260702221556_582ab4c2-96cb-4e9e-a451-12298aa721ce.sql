
DO $$ BEGIN CREATE TYPE public.wallet_owner_kind AS ENUM ('user','cooperative'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE public.wallet_kind AS ENUM ('sales','savings','general'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE public.wallet_tx_direction AS ENUM ('credit','debit'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE public.wallet_tx_status AS ENUM ('pending','completed','failed','cancelled'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE public.wallet_tx_category AS ENUM ('sale','purchase','savings_deposit','savings_withdraw','transfer_in','transfer_out','topup','payout','adjustment','fee'); EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE public.wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_kind public.wallet_owner_kind NOT NULL,
  owner_id UUID NOT NULL,
  kind public.wallet_kind NOT NULL,
  balance_fcfa BIGINT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'XAF',
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner_kind, owner_id, kind)
);
GRANT SELECT, INSERT, UPDATE ON public.wallets TO authenticated;
GRANT ALL ON public.wallets TO service_role;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_coop_member(_user UUID, _coop UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.cooperative_members WHERE user_id = _user AND cooperative_id = _coop)
      OR EXISTS (SELECT 1 FROM public.cooperatives WHERE id = _coop AND owner_id = _user);
$$;

CREATE POLICY "wallets_select" ON public.wallets FOR SELECT TO authenticated USING (
  (owner_kind = 'user' AND owner_id = auth.uid())
  OR (owner_kind = 'cooperative' AND public.is_coop_member(auth.uid(), owner_id))
  OR private.has_role(auth.uid(), 'admin'::public.app_role)
);
CREATE POLICY "wallets_insert" ON public.wallets FOR INSERT TO authenticated WITH CHECK (
  (owner_kind = 'user' AND owner_id = auth.uid())
  OR (owner_kind = 'cooperative' AND public.is_coop_member(auth.uid(), owner_id))
  OR private.has_role(auth.uid(), 'admin'::public.app_role)
);
CREATE POLICY "wallets_update" ON public.wallets FOR UPDATE TO authenticated USING (
  (owner_kind = 'user' AND owner_id = auth.uid())
  OR (owner_kind = 'cooperative' AND public.is_coop_member(auth.uid(), owner_id))
  OR private.has_role(auth.uid(), 'admin'::public.app_role)
);

CREATE TABLE public.wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
  direction public.wallet_tx_direction NOT NULL,
  amount_fcfa BIGINT NOT NULL CHECK (amount_fcfa > 0),
  category public.wallet_tx_category NOT NULL DEFAULT 'adjustment',
  status public.wallet_tx_status NOT NULL DEFAULT 'completed',
  description TEXT,
  related_order_id UUID,
  related_wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
  created_by UUID NOT NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.wallet_transactions TO authenticated;
GRANT ALL ON public.wallet_transactions TO service_role;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_access_wallet(_user UUID, _wallet UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.wallets w WHERE w.id = _wallet AND (
      (w.owner_kind = 'user' AND w.owner_id = _user)
      OR (w.owner_kind = 'cooperative' AND public.is_coop_member(_user, w.owner_id))
    )
  );
$$;

CREATE POLICY "wtx_select" ON public.wallet_transactions FOR SELECT TO authenticated USING (
  public.can_access_wallet(auth.uid(), wallet_id) OR private.has_role(auth.uid(), 'admin'::public.app_role)
);
CREATE POLICY "wtx_insert" ON public.wallet_transactions FOR INSERT TO authenticated WITH CHECK (
  public.can_access_wallet(auth.uid(), wallet_id) OR private.has_role(auth.uid(), 'admin'::public.app_role)
);
CREATE POLICY "wtx_update" ON public.wallet_transactions FOR UPDATE TO authenticated USING (
  public.can_access_wallet(auth.uid(), wallet_id) OR private.has_role(auth.uid(), 'admin'::public.app_role)
);

CREATE OR REPLACE FUNCTION public.apply_wallet_tx()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE delta BIGINT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'completed' THEN
      delta := CASE WHEN NEW.direction = 'credit' THEN NEW.amount_fcfa ELSE -NEW.amount_fcfa END;
      UPDATE public.wallets SET balance_fcfa = balance_fcfa + delta, updated_at = now() WHERE id = NEW.wallet_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'completed' AND NEW.status = 'completed' THEN
      delta := CASE WHEN NEW.direction = 'credit' THEN NEW.amount_fcfa ELSE -NEW.amount_fcfa END;
      UPDATE public.wallets SET balance_fcfa = balance_fcfa + delta, updated_at = now() WHERE id = NEW.wallet_id;
    ELSIF OLD.status = 'completed' AND NEW.status <> 'completed' THEN
      delta := CASE WHEN OLD.direction = 'credit' THEN -OLD.amount_fcfa ELSE OLD.amount_fcfa END;
      UPDATE public.wallets SET balance_fcfa = balance_fcfa + delta, updated_at = now() WHERE id = OLD.wallet_id;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_apply_wallet_tx
AFTER INSERT OR UPDATE ON public.wallet_transactions
FOR EACH ROW EXECUTE FUNCTION public.apply_wallet_tx();

CREATE TRIGGER trg_wallets_updated_at
BEFORE UPDATE ON public.wallets
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.provision_user_wallets()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.wallets (owner_kind, owner_id, kind, label) VALUES
    ('user', NEW.id, 'general', 'Portefeuille'),
    ('user', NEW.id, 'sales', 'Ventes'),
    ('user', NEW.id, 'savings', 'Épargne')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_provision_user_wallets
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.provision_user_wallets();

INSERT INTO public.wallets (owner_kind, owner_id, kind, label)
SELECT 'user', p.id, k.kind::public.wallet_kind, k.label
FROM public.profiles p
CROSS JOIN (VALUES ('general','Portefeuille'),('sales','Ventes'),('savings','Épargne')) AS k(kind,label)
ON CONFLICT DO NOTHING;

INSERT INTO public.wallets (owner_kind, owner_id, kind, label)
SELECT 'cooperative', c.id, k.kind::public.wallet_kind, k.label
FROM public.cooperatives c
CROSS JOIN (VALUES ('general','Caisse'),('sales','Ventes'),('savings','Épargne')) AS k(kind,label)
ON CONFLICT DO NOTHING;
