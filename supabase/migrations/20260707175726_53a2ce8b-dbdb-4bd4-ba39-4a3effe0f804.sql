
CREATE OR REPLACE FUNCTION public.notify_order_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  admin_id UUID;
  agent_owner UUID;
BEGIN
  IF TG_OP='INSERT' THEN
    PERFORM public.log_order_event(NEW.id, 'order_created', NEW.buyer_id, 'buyer',
      'Commande créée — mode ' || COALESCE(NEW.payment_method::text, '—'),
      jsonb_build_object('total_cfa', NEW.total_cfa, 'payment_method', NEW.payment_method));

    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Commande enregistrée','Votre commande #'||substr(NEW.id::text,1,8)||' est en cours de traitement.','/orders/'||NEW.id);
    IF NEW.seller_id IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(NEW.seller_id,'Nouvelle commande','Vous avez reçu une commande de '||NEW.total_cfa||' FCFA.','/orders/'||NEW.id);
    END IF;
    IF NEW.delivery_agency_id IS NOT NULL THEN
      SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
      IF agent_owner IS NOT NULL THEN
        INSERT INTO public.notifications(user_id,title,body,link)
        VALUES(agent_owner,'Nouvelle livraison à effectuer','Commande #'||substr(NEW.id::text,1,8)||' à livrer à '||COALESCE(NEW.delivery_address,'—'),'/deliveries');
      END IF;
    END IF;
    FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(admin_id,'Nouvelle commande plateforme','Commande #'||substr(NEW.id::text,1,8)||' — '||NEW.total_cfa||' FCFA','/admin');
    END LOOP;

  ELSIF TG_OP='UPDATE' AND NEW.status<>OLD.status THEN
    PERFORM public.log_order_event(NEW.id, 'status_' || NEW.status::text, auth.uid(), NULL,
      'Statut : ' || OLD.status::text || ' → ' || NEW.status::text,
      jsonb_build_object('from', OLD.status, 'to', NEW.status));

    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Commande mise à jour','Statut : '||NEW.status::text,'/orders/'||NEW.id);
    IF NEW.seller_id IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(NEW.seller_id,'Commande #'||substr(NEW.id::text,1,8),'Nouveau statut : '||NEW.status::text,'/orders/'||NEW.id);
    END IF;
    IF NEW.status IN ('paid','shipped') AND NEW.delivery_agency_id IS NOT NULL THEN
      SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
      IF agent_owner IS NOT NULL THEN
        INSERT INTO public.notifications(user_id,title,body,link)
        VALUES(agent_owner,'Commande à livrer','Commande #'||substr(NEW.id::text,1,8)||' prête pour livraison.','/deliveries');
      END IF;
    END IF;
    FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(admin_id,'Étape commande','#'||substr(NEW.id::text,1,8)||' → '||NEW.status::text,'/admin');
    END LOOP;
  END IF;

  IF TG_OP='UPDATE' AND COALESCE(NEW.delivery_agency_id::text,'') <> COALESCE(OLD.delivery_agency_id::text,'')
     AND NEW.delivery_agency_id IS NOT NULL THEN
    PERFORM public.log_order_event(NEW.id, 'agency_assigned', auth.uid(), NULL,
      'Livraison prise en charge par une agence',
      jsonb_build_object('agency_id', NEW.delivery_agency_id));
    SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
    IF agent_owner IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(agent_owner,'Livraison assignée','Commande #'||substr(NEW.id::text,1,8),'/deliveries');
    END IF;
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Livreur assigné','Un livreur va prendre en charge votre commande #'||substr(NEW.id::text,1,8),'/orders/'||NEW.id);
  END IF;

  RETURN NEW;
END $function$;
