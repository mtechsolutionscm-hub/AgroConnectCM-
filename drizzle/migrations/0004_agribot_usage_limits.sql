ALTER TABLE public.agribot_messages ADD COLUMN IF NOT EXISTS parts jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE public.agribot_usage (
  subject text NOT NULL,
  day date NOT NULL DEFAULT current_date,
  count int NOT NULL DEFAULT 0,
  PRIMARY KEY (subject, day)
);
GRANT ALL ON public.agribot_usage TO service_role;
ALTER TABLE public.agribot_usage ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.agribot_consume(_subject text, _limit int)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c int;
BEGIN
  INSERT INTO public.agribot_usage(subject, day, count) VALUES (_subject, current_date, 1)
  ON CONFLICT (subject, day) DO UPDATE SET count = agribot_usage.count + 1
  WHERE agribot_usage.count < _limit
  RETURNING count INTO c;
  RETURN c;
END $$;
REVOKE ALL ON FUNCTION public.agribot_consume(text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agribot_consume(text, int) TO service_role;