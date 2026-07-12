
ALTER VIEW public.v_wallet_reconciliation SET (security_invoker = true);

ALTER FUNCTION public.ledger_forbid_change() SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.post_wallet_tx_to_ledger() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ledger_forbid_change() FROM PUBLIC, anon, authenticated;
