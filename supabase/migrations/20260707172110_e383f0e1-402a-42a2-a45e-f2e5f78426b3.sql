
REVOKE EXECUTE ON FUNCTION public.log_order_event(UUID, TEXT, UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_order_party(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_order_signature_event() FROM PUBLIC, anon, authenticated;
