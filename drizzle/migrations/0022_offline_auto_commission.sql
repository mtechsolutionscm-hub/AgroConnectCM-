CREATE OR REPLACE FUNCTION public.public_platform_stats()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (SELECT * FROM public.platform_settings LIMIT 1),
  p AS (SELECT COALESCE((SELECT platform_commission_pct FROM s), 7)::numeric / 100 AS r),
  o AS (SELECT * FROM public.orders WHERE status NOT IN ('pending_payment','cancelled','refunded'))
  SELECT jsonb_build_object(
    'listings_active', (SELECT count(*) FROM public.listings WHERE is_active),
    'sellers', (SELECT count(DISTINCT seller_id) FROM public.listings WHERE is_active),
    'cooperatives', (SELECT count(*) FROM public.cooperatives),
    'orders_total', (SELECT count(*) FROM o) + COALESCE((SELECT offline_orders_total FROM s),0),
    'orders_24h', (SELECT count(*) FROM o WHERE created_at >= now() - interval '24 hours') + COALESCE((SELECT offline_orders_24h FROM s),0),
    'gmv_total', (SELECT COALESCE(sum(total_cfa),0) FROM o) + COALESCE((SELECT offline_gmv_total FROM s),0),
    'gmv_24h', (SELECT COALESCE(sum(total_cfa),0) FROM o WHERE created_at >= now() - interval '24 hours') + COALESCE((SELECT offline_gmv_24h FROM s),0),
    'gmv_7d', (SELECT COALESCE(sum(total_cfa),0) FROM o WHERE created_at >= now() - interval '7 days') + COALESCE((SELECT offline_gmv_7d FROM s),0),
    'gmv_30d', (SELECT COALESCE(sum(total_cfa),0) FROM o WHERE created_at >= now() - interval '30 days') + COALESCE((SELECT offline_gmv_30d FROM s),0),
    'commissions_24h', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '24 hours') + round(COALESCE((SELECT offline_gmv_24h FROM s),0) * (SELECT r FROM p)),
    'commissions_7d', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '7 days') + round(COALESCE((SELECT offline_gmv_7d FROM s),0) * (SELECT r FROM p)),
    'commissions_30d', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '30 days') + round(COALESCE((SELECT offline_gmv_30d FROM s),0) * (SELECT r FROM p)),
    'commissions_total', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed') + round(COALESCE((SELECT offline_gmv_total FROM s),0) * (SELECT r FROM p)),
    'commission_pct', (SELECT platform_commission_pct FROM s),
    'generated_at', now()
  );
$$;
REVOKE ALL ON FUNCTION public.public_platform_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_platform_stats() TO anon, authenticated;