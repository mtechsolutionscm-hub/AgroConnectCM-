ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS offline_gmv_24h bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS offline_gmv_7d bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS offline_gmv_30d bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS offline_gmv_total bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS offline_orders_24h integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS offline_orders_total integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.public_platform_stats()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (SELECT * FROM public.platform_settings LIMIT 1),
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
    'commissions_24h', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '24 hours'),
    'commissions_7d', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '7 days'),
    'commissions_30d', (SELECT COALESCE(sum(amount_fcfa),0) FROM public.wallet_transactions WHERE category = 'commission' AND status = 'completed' AND created_at >= now() - interval '30 days'),
    'commission_pct', (SELECT platform_commission_pct FROM s),
    'generated_at', now()
  );
$$;
REVOKE ALL ON FUNCTION public.public_platform_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_platform_stats() TO anon, authenticated;