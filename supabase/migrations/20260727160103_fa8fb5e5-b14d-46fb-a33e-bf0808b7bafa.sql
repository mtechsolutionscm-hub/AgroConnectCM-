CREATE TABLE public.notchpay_events (
  id BIGSERIAL PRIMARY KEY,
  reference TEXT NOT NULL,
  event TEXT NOT NULL,
  source TEXT NOT NULL,
  http_status INTEGER,
  latency_ms INTEGER,
  message TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notchpay_events_ref_idx ON public.notchpay_events(reference, created_at DESC);
CREATE INDEX notchpay_events_created_idx ON public.notchpay_events(created_at DESC);

GRANT SELECT ON public.notchpay_events TO authenticated;
GRANT ALL ON public.notchpay_events TO service_role;

ALTER TABLE public.notchpay_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins read notchpay events"
  ON public.notchpay_events FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'));