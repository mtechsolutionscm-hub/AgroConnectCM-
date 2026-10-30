CREATE TABLE public.b2b_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company text NOT NULL CHECK (length(company) BETWEEN 2 AND 200),
  contact_name text NOT NULL CHECK (length(contact_name) BETWEEN 2 AND 120),
  phone text NOT NULL CHECK (length(phone) BETWEEN 6 AND 30),
  email text CHECK (email IS NULL OR length(email) <= 200),
  sector text,
  request_type text NOT NULL,
  products text NOT NULL CHECK (length(products) BETWEEN 2 AND 1000),
  volume text,
  frequency text,
  delivery_region text,
  start_date date,
  duration text,
  budget text,
  message text CHECK (message IS NULL OR length(message) <= 3000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','negotiation','signed','declined')),
  admin_note text,
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.b2b_requests TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.b2b_requests TO authenticated;
GRANT ALL ON public.b2b_requests TO service_role;
ALTER TABLE public.b2b_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "b2b req insert" ON public.b2b_requests FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'new' AND admin_note IS NULL AND (user_id IS NULL OR user_id = auth.uid()));
CREATE POLICY "b2b req own read" ON public.b2b_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "b2b req admin update" ON public.b2b_requests FOR UPDATE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "b2b req admin delete" ON public.b2b_requests FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'::app_role));