
-- Fix: attach missing triggers so notifications, wallet balances and escrow settlement all work.

-- 1) Auto-provision profile + roles + wallets on signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS on_auth_user_wallets ON auth.users;
CREATE TRIGGER on_auth_user_wallets
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.provision_user_wallets();

-- 2) Enrich order notifications: notify buyer + seller + assigned agent + admins
CREATE OR REPLACE FUNCTION public.notify_order_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE
  admin_id UUID;
  agent_owner UUID;
BEGIN
  IF TG_OP='INSERT' THEN
    -- buyer
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Commande enregistrée','Votre commande #'||substr(NEW.id::text,1,8)||' est en cours de traitement.','/orders/'||NEW.id);
    -- seller
    IF NEW.seller_id IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(NEW.seller_id,'Nouvelle commande','Vous avez reçu une commande de '||NEW.total_cfa||' FCFA.','/orders/'||NEW.id);
    END IF;
    -- assigned transporter (agency owner)
    IF NEW.delivery_agency_id IS NOT NULL THEN
      SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
      IF agent_owner IS NOT NULL THEN
        INSERT INTO public.notifications(user_id,title,body,link)
        VALUES(agent_owner,'Nouvelle livraison à effectuer','Commande #'||substr(NEW.id::text,1,8)||' à livrer à '||COALESCE(NEW.delivery_address,'—'),'/deliveries');
      END IF;
    END IF;
    -- all admins
    FOR admin_id IN SELECT user_id FROM public.user_roles WHERE role='admin' LOOP
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(admin_id,'Nouvelle commande plateforme','Commande #'||substr(NEW.id::text,1,8)||' — '||NEW.total_cfa||' FCFA','/admin');
    END LOOP;
  ELSIF TG_OP='UPDATE' AND NEW.status<>OLD.status THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Commande mise à jour','Statut : '||NEW.status::text,'/orders/'||NEW.id);
    IF NEW.seller_id IS NOT NULL THEN
      INSERT INTO public.notifications(user_id,title,body,link)
      VALUES(NEW.seller_id,'Commande #'||substr(NEW.id::text,1,8),'Nouveau statut : '||NEW.status::text,'/orders/'||NEW.id);
    END IF;
    -- transporter alerted when order becomes paid/shipped
    IF NEW.status IN ('paid','shipped') AND NEW.delivery_agency_id IS NOT NULL THEN
      SELECT owner_id INTO agent_owner FROM public.delivery_agencies WHERE id=NEW.delivery_agency_id;
      IF agent_owner IS NOT NULL THEN
        INSERT INTO public.notifications(user_id,title,body,link)
        VALUES(agent_owner,'Commande à livrer','Commande #'||substr(NEW.id::text,1,8)||' prête pour livraison.','/deliveries');
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_order_status ON public.orders;
CREATE TRIGGER trg_notify_order_status
  AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_order_status();

-- 3) Join requests notifications
DROP TRIGGER IF EXISTS trg_notify_join_request ON public.cooperative_join_requests;
CREATE TRIGGER trg_notify_join_request
  AFTER INSERT OR UPDATE ON public.cooperative_join_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_join_request();

-- 4) Wallet balance auto-updates on transactions
DROP TRIGGER IF EXISTS trg_apply_wallet_tx ON public.wallet_transactions;
CREATE TRIGGER trg_apply_wallet_tx
  AFTER INSERT OR UPDATE ON public.wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.apply_wallet_tx();

-- 5) Dual signature triggers escrow settlement
DROP TRIGGER IF EXISTS trg_check_dual_signature ON public.order_signatures;
CREATE TRIGGER trg_check_dual_signature
  AFTER INSERT ON public.order_signatures
  FOR EACH ROW EXECUTE FUNCTION public.check_dual_signature();

-- 6) New agency notifies admins
DROP TRIGGER IF EXISTS trg_notify_new_agency ON public.delivery_agencies;
CREATE TRIGGER trg_notify_new_agency
  AFTER INSERT ON public.delivery_agencies
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_agency();

-- 7) updated_at maintenance
DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_join_req_updated_at ON public.cooperative_join_requests;
CREATE TRIGGER trg_join_req_updated_at BEFORE UPDATE ON public.cooperative_join_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_delivery_agencies_updated_at ON public.delivery_agencies;
CREATE TRIGGER trg_delivery_agencies_updated_at BEFORE UPDATE ON public.delivery_agencies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8) Backfill: provision profiles/roles/wallets for existing users who missed it
INSERT INTO public.profiles (id, full_name, email)
SELECT u.id, COALESCE(u.raw_user_meta_data->>'full_name', u.email), u.email
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'customer'::app_role FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role='customer')
ON CONFLICT DO NOTHING;

INSERT INTO public.wallets (owner_kind, owner_id, kind, label)
SELECT 'user', u.id, k.kind, k.label
FROM auth.users u
CROSS JOIN (VALUES ('general'::wallet_kind,'Portefeuille'), ('sales'::wallet_kind,'Ventes'), ('savings'::wallet_kind,'Épargne')) AS k(kind,label)
WHERE NOT EXISTS (
  SELECT 1 FROM public.wallets w
  WHERE w.owner_kind='user' AND w.owner_id=u.id AND w.kind=k.kind
)
ON CONFLICT DO NOTHING;
