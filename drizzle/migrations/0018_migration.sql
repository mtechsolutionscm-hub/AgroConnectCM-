CREATE TABLE public.news_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  excerpt text,
  body text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'news' CHECK (category IN ('news','blog','bulletin')),
  cover_url text,
  source_type text,
  source_ref text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at timestamptz,
  author_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.news_posts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.news_posts TO authenticated;
GRANT ALL ON public.news_posts TO service_role;
ALTER TABLE public.news_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "news public read" ON public.news_posts FOR SELECT TO anon, authenticated USING (status = 'published' OR private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "news admin write" ON public.news_posts FOR ALL TO authenticated USING (private.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));

CREATE TABLE public.b2b_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  event_type text NOT NULL DEFAULT 'rencontre',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  location text,
  region text,
  organizer text,
  link text,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','cancelled')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.b2b_events TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.b2b_events TO authenticated;
GRANT ALL ON public.b2b_events TO service_role;
ALTER TABLE public.b2b_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "events public read" ON public.b2b_events FOR SELECT TO anon, authenticated USING (status <> 'draft' OR private.has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "events admin write" ON public.b2b_events FOR ALL TO authenticated USING (private.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));