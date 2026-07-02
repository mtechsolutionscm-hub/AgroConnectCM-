
REVOKE EXECUTE ON FUNCTION public.settle_order(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refund_order(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_order(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_order(uuid) TO service_role;
