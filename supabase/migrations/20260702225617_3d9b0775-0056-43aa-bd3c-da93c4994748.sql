
CREATE OR REPLACE FUNCTION public.available_points(_user UUID)
RETURNS INTEGER LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE total INTEGER;
BEGIN
  IF auth.uid() IS NULL OR (auth.uid() <> _user AND NOT private.has_role(auth.uid(),'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT COALESCE(SUM(CASE WHEN direction='earn' AND status='available' THEN points
                           WHEN direction='redeem' THEN -points ELSE 0 END), 0)::INTEGER
    INTO total FROM public.point_ledger WHERE user_id = _user;
  RETURN total;
END $$;
