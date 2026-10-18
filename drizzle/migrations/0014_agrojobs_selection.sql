ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS custom_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS scoring_criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS positions integer;
ALTER TABLE public.job_applications ADD COLUMN IF NOT EXISTS answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS total_score numeric,
  ADD COLUMN IF NOT EXISTS stage_changed_at timestamptz;

CREATE OR REPLACE FUNCTION public.guard_job_moderation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF private.has_role(auth.uid(),'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN NEW.moderation_status := 'pending'; RETURN NEW; END IF;
  IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status THEN
    IF NOT ((OLD.moderation_status='approved' AND NEW.moderation_status='paused')
         OR (OLD.moderation_status='paused' AND NEW.moderation_status='approved')) THEN
      NEW.moderation_status := OLD.moderation_status;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_job_moderation ON public.jobs;
CREATE TRIGGER trg_guard_job_moderation BEFORE INSERT OR UPDATE ON public.jobs
FOR EACH ROW EXECUTE FUNCTION public.guard_job_moderation();

CREATE OR REPLACE FUNCTION public.touch_stage_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.pipeline_stage IS DISTINCT FROM OLD.pipeline_stage THEN NEW.stage_changed_at := now(); END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_touch_stage_changed ON public.job_applications;
CREATE TRIGGER trg_touch_stage_changed BEFORE UPDATE ON public.job_applications
FOR EACH ROW EXECUTE FUNCTION public.touch_stage_changed();