CREATE OR REPLACE FUNCTION public.guard_enrollment_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF private.has_role(auth.uid(), 'admin'::app_role) OR auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending'; NEW.review_note := NULL; NEW.reviewed_at := NULL; NEW.reviewed_by := NULL;
  ELSE
    NEW.status := OLD.status; NEW.review_note := OLD.review_note; NEW.reviewed_at := OLD.reviewed_at; NEW.reviewed_by := OLD.reviewed_by;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_enrollment_review ON public.training_enrollments;
CREATE TRIGGER trg_guard_enrollment_review BEFORE INSERT OR UPDATE ON public.training_enrollments
FOR EACH ROW EXECUTE FUNCTION public.guard_enrollment_review();