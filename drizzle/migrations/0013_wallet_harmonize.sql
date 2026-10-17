CREATE TABLE public.wallet_reconciliation_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id uuid NOT NULL,
  balance_before bigint NOT NULL,
  balance_after bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.wallet_reconciliation_log TO authenticated;
GRANT ALL ON public.wallet_reconciliation_log TO service_role;
ALTER TABLE public.wallet_reconciliation_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read reconciliation log" ON public.wallet_reconciliation_log
  FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.wallet_harmonize()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN
    SELECT w.id, w.balance_fcfa AS bal,
      COALESCE(SUM(CASE WHEN t.status='completed' THEN CASE WHEN t.direction='credit' THEN t.amount_fcfa ELSE -t.amount_fcfa END END),0) AS computed
    FROM public.wallets w LEFT JOIN public.wallet_transactions t ON t.wallet_id = w.id
    GROUP BY w.id
  LOOP
    IF r.bal <> r.computed THEN
      INSERT INTO public.wallet_reconciliation_log(wallet_id, balance_before, balance_after) VALUES (r.id, r.bal, r.computed);
      UPDATE public.wallets SET balance_fcfa = r.computed, updated_at = now() WHERE id = r.id;
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.wallet_harmonize() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_harmonize() TO service_role;