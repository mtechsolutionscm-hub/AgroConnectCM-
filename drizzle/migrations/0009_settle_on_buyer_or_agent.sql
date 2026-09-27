CREATE OR REPLACE FUNCTION public.check_dual_signature() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE st text;
BEGIN
  SELECT status::text INTO st FROM public.orders WHERE id = NEW.order_id;
  -- Settle as soon as the buyer confirms (directly, or through the agent entering the buyer's delivery code),
  -- provided the order is paid. Commissions stay deducted from the seller's payout in settle_order.
  IF NEW.role = 'buyer' AND st IN ('paid','preparing','shipped','delivered_by_agent','delivered_confirmed','confirmed','delivered') THEN
    PERFORM public.settle_order(NEW.order_id);
  ELSIF NEW.role = 'agent' THEN
    UPDATE public.orders SET status='delivered_by_agent', delivered_at=now()
      WHERE id=NEW.order_id AND status IN ('paid','shipped','preparing','confirmed');
  END IF;
  RETURN NEW;
END $$;