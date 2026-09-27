CREATE OR REPLACE FUNCTION public.notify_all_on_new_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _title text; _body text; _link text; _creator uuid;
BEGIN
  IF TG_TABLE_NAME = 'listings' THEN
    IF NOT NEW.is_active THEN RETURN NEW; END IF;
    _title := 'Nouveau produit : ' || NEW.title; _body := coalesce(NEW.region,'') || ' · ' || NEW.price_cfa || ' FCFA / ' || NEW.unit;
    _link := '/listings/' || NEW.id; _creator := NEW.seller_id;
  ELSIF TG_TABLE_NAME = 'jobs' THEN
    _title := 'Nouvelle offre d''emploi : ' || NEW.title; _body := coalesce(NEW.location,''); _link := '/jobs'; _creator := NEW.poster_id;
  ELSIF TG_TABLE_NAME = 'training_modules' THEN
    IF NOT NEW.is_published THEN RETURN NEW; END IF;
    _title := 'Nouvelle formation : ' || NEW.title; _body := coalesce(left(NEW.description,140),''); _link := '/trainings'; _creator := NEW.author_id;
  ELSIF TG_TABLE_NAME = 'climate_alerts' THEN
    _title := 'Alerte climat (' || NEW.region || ') : ' || NEW.title; _body := left(NEW.message,160); _link := '/alerts'; _creator := NEW.created_by;
  ELSIF TG_TABLE_NAME = 'cooperatives' THEN
    _title := 'Nouvelle coopérative : ' || NEW.name; _body := coalesce(NEW.region,''); _link := '/cooperatives/' || NEW.id; _creator := NEW.owner_id;
  ELSE RETURN NEW; END IF;

  INSERT INTO public.notifications (user_id, title, body, link)
  SELECT p.id, left(_title,200), _body, _link FROM public.profiles p
  WHERE p.id IS DISTINCT FROM _creator
    AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role = 'institution');
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notify_all_on_new_item: %', SQLERRM;
  RETURN NEW;
END $$;