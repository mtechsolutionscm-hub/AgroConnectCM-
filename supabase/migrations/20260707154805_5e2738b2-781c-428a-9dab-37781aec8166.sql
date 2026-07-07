
ALTER TABLE public.orders REPLICA IDENTITY FULL;
ALTER TABLE public.order_signatures REPLICA IDENTITY FULL;
ALTER TABLE public.shipments REPLICA IDENTITY FULL;
ALTER TABLE public.delivery_locations REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.order_signatures;
ALTER PUBLICATION supabase_realtime ADD TABLE public.shipments;
