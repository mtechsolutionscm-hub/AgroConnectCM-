
-- 1. Lock financial columns on orders against direct user updates
CREATE OR REPLACE FUNCTION public.guard_order_financials()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  jwt_role text := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    ''
  );
BEGIN
  IF jwt_role = 'service_role' OR jwt_role = '' THEN
    RETURN NEW;
  END IF;

  IF NEW.total_cfa IS DISTINCT FROM OLD.total_cfa
     OR NEW.delivery_fee_fcfa IS DISTINCT FROM OLD.delivery_fee_fcfa
     OR NEW.buyer_id IS DISTINCT FROM OLD.buyer_id
     OR NEW.seller_id IS DISTINCT FROM OLD.seller_id
     OR NEW.cooperative_id IS DISTINCT FROM OLD.cooperative_id
     OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
     OR NEW.total_weight_kg IS DISTINCT FROM OLD.total_weight_kg
     OR NEW.buyer_pin_hash IS DISTINCT FROM OLD.buyer_pin_hash
  THEN
    RAISE EXCEPTION 'Modification interdite des montants ou parties de la commande';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_financials ON public.orders;
CREATE TRIGGER trg_guard_order_financials
BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.guard_order_financials();

-- 2. Order items must carry the real listing price
CREATE OR REPLACE FUNCTION public.guard_order_item_price()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  real_price integer;
BEGIN
  SELECT price_cfa INTO real_price FROM public.listings WHERE id = NEW.listing_id;
  IF real_price IS NULL THEN
    RAISE EXCEPTION 'Article introuvable';
  END IF;
  IF NEW.quantity IS NULL OR NEW.quantity <= 0 THEN
    RAISE EXCEPTION 'Quantité invalide';
  END IF;
  -- Always force the server-side price; never trust the submitted value
  NEW.unit_price_cfa := real_price;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_item_price ON public.order_items;
CREATE TRIGGER trg_guard_order_item_price
BEFORE INSERT ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.guard_order_item_price();

-- 3. Escrow breakdown must be arithmetically consistent with configured rates
CREATE OR REPLACE FUNCTION public.guard_escrow_breakdown()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  platform_pct numeric;
  coop_pct numeric := 0;
  expected_platform integer;
  expected_coop integer;
BEGIN
  SELECT platform_commission_pct INTO platform_pct FROM public.platform_settings WHERE id = true;
  IF platform_pct IS NULL OR platform_pct < 0 OR platform_pct > 100 THEN
    platform_pct := 7;
  END IF;

  IF NEW.cooperative_id IS NOT NULL THEN
    SELECT commission_pct INTO coop_pct FROM public.cooperatives WHERE id = NEW.cooperative_id;
    IF coop_pct IS NULL OR coop_pct < 0 OR coop_pct > 100 THEN
      coop_pct := 0;
    END IF;
  END IF;

  expected_platform := round(NEW.subtotal_fcfa * platform_pct / 100.0);
  expected_coop := round(NEW.subtotal_fcfa * coop_pct / 100.0);

  IF NEW.subtotal_fcfa < 0 OR NEW.delivery_fee_fcfa < 0 THEN
    RAISE EXCEPTION 'Montants négatifs interdits';
  END IF;
  IF NEW.platform_fee_fcfa IS DISTINCT FROM expected_platform THEN
    RAISE EXCEPTION 'Commission plateforme incohérente (attendu %, reçu %)', expected_platform, NEW.platform_fee_fcfa;
  END IF;
  IF NEW.coop_fee_fcfa IS DISTINCT FROM expected_coop THEN
    RAISE EXCEPTION 'Part coopérative incohérente (attendu %, reçu %)', expected_coop, NEW.coop_fee_fcfa;
  END IF;
  IF NEW.seller_net_fcfa IS DISTINCT FROM (NEW.subtotal_fcfa - NEW.platform_fee_fcfa - NEW.coop_fee_fcfa) THEN
    RAISE EXCEPTION 'Net vendeur incohérent';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_escrow_breakdown ON public.order_escrow;
CREATE TRIGGER trg_guard_escrow_breakdown
BEFORE INSERT OR UPDATE ON public.order_escrow
FOR EACH ROW EXECUTE FUNCTION public.guard_escrow_breakdown();

-- 4. Helper: expected chargeable amount for an order, from the immutable escrow row
CREATE OR REPLACE FUNCTION public.order_expected_total(_order uuid)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.subtotal_fcfa + e.delivery_fee_fcfa
  FROM public.order_escrow e
  WHERE e.order_id = _order
$$;

REVOKE ALL ON FUNCTION public.order_expected_total(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.order_expected_total(uuid) TO authenticated, service_role;
