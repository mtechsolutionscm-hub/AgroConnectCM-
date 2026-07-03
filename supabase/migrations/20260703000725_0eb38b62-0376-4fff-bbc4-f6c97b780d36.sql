CREATE TABLE public.coop_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL UNIQUE REFERENCES public.cooperatives(id) ON DELETE CASCADE,
  login_id TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id)
);

GRANT ALL ON public.coop_credentials TO service_role;
ALTER TABLE public.coop_credentials ENABLE ROW LEVEL SECURITY;
-- No policies granted: only service_role bypasses RLS via server functions.

CREATE TABLE public.coop_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX coop_sessions_coop_idx ON public.coop_sessions(cooperative_id);
CREATE INDEX coop_sessions_expires_idx ON public.coop_sessions(expires_at);

GRANT ALL ON public.coop_sessions TO service_role;
ALTER TABLE public.coop_sessions ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER coop_credentials_updated BEFORE UPDATE ON public.coop_credentials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();