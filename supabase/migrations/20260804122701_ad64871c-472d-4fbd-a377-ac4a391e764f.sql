CREATE OR REPLACE FUNCTION public.public_platform_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'listings_active', (SELECT count(*) FROM public.listings WHERE is_active),
    'sellers', (SELECT count(DISTINCT seller_id) FROM public.listings WHERE is_active),
    'cooperatives', (SELECT count(*) FROM public.cooperatives),
    'orders_total', (SELECT count(*) FROM public.orders WHERE status NOT IN ('pending_payment','cancelled')),
    'orders_24h', (SELECT count(*) FROM public.orders WHERE status NOT IN ('pending_payment','cancelled') AND created_at >= now() - interval '24 hours'),
    'gmv_total', (SELECT COALESCE(sum(total_cfa),0) FROM public.orders WHERE status NOT IN ('pending_payment','cancelled')),
    'gmv_24h', (SELECT COALESCE(sum(total_cfa),0) FROM public.orders WHERE status NOT IN ('pending_payment','cancelled') AND created_at >= now() - interval '24 hours'),
    'gmv_7d', (SELECT COALESCE(sum(total_cfa),0) FROM public.orders WHERE status NOT IN ('pending_payment','cancelled') AND created_at >= now() - interval '7 days'),
    'commissions_24h', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '24 hours'),
    'commissions_7d', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '7 days'),
    'commissions_30d', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '30 days'),
    'commission_pct', (SELECT platform_commission_pct FROM public.platform_settings LIMIT 1),
    'generated_at', now()
  );
$$;

REVOKE ALL ON FUNCTION public.public_platform_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_platform_stats() TO anon, authenticated;