ALTER TABLE public.listings ADD COLUMN view_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.news_posts ADD COLUMN view_count integer NOT NULL DEFAULT 0;
UPDATE public.listings SET view_count = 215 + floor(random()*286)::int;
UPDATE public.news_posts SET view_count = 215 + floor(random()*286)::int;
CREATE OR REPLACE FUNCTION public.increment_view(_kind text, _id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  IF _kind = 'listing' THEN UPDATE listings SET view_count = view_count + 1 WHERE id = _id RETURNING view_count INTO n;
  ELSIF _kind = 'news' THEN UPDATE news_posts SET view_count = view_count + 1 WHERE id = _id AND status = 'published' RETURNING view_count INTO n;
  END IF;
  RETURN n;
END $$;
GRANT EXECUTE ON FUNCTION public.increment_view(text, uuid) TO anon, authenticated;