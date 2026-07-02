
CREATE OR REPLACE FUNCTION public.available_points(_user UUID)
RETURNS INTEGER LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT COALESCE(SUM(CASE WHEN direction='earn' AND status='available' THEN points
                           WHEN direction='redeem' THEN -points ELSE 0 END), 0)::INTEGER
  FROM public.point_ledger WHERE user_id = _user;
$$;
