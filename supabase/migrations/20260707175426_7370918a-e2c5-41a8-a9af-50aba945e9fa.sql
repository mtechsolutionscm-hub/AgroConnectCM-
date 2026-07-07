
ALTER TABLE public.order_signatures ADD COLUMN IF NOT EXISTS proof_url text;

CREATE OR REPLACE FUNCTION public.log_order_signature_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  ord RECORD;
  admin_id UUID;
BEGIN
  SELECT id, buyer_id, seller_id, delivery_agency_id FROM public.orders WHERE id = NEW.order_id INTO ord;

  PERFORM public.log_order_event(NEW.order_id,
    CASE WHEN NEW.role::text = 'agent' THEN 'signed_by_agent' ELSE 'signed_by_buyer' END,
    NEW.signer_id, NEW.role::text,
    CASE WHEN NEW.role::text = 'agent' THEN 'Livreur : livraison confirmée par code'
         ELSE 'Acheteur : réception confirmée' END,
    jsonb_build_object('notes', NEW.notes, 'proof_url', NEW.proof_url, 'signature_id', NEW.id));

  IF ord.buyer_id IS NOT NULL AND NEW.role::text = 'agent' THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(ord.buyer_id,'Livraison validée','Le livreur a confirmé la remise de votre commande #'||substr(ord.id::text,1,8),'/orders/'||ord.id);
  END IF;
  IF ord.seller_id IS NOT NULL THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(ord.seller_id,'Preuve de livraison',
      CASE WHEN NEW.role::text = 'agent' THEN 'Livreur a signé la livraison' ELSE 'Acheteur a confirmé la réception' END
        ||' — commande #'||substr(ord.id::text,1,8),
      '/orders/'||ord.id);
  END IF;
  FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(admin_id,'Signature commande',
      'Rôle '||NEW.role::text||' — #'||substr(ord.id::text,1,8),
      '/admin');
  END LOOP;

  RETURN NEW;
END $function$;
