
CREATE TYPE public.app_role AS ENUM ('customer','farmer','cooperative','admin');
CREATE TYPE public.order_status AS ENUM ('pending','confirmed','preparing','shipped','delivered','cancelled');
CREATE TYPE public.join_status AS ENUM ('pending','approved','rejected');

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT, phone TEXT, country TEXT, region TEXT, avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO anon;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- USER ROLES
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- COOPERATIVES
CREATE TABLE public.cooperatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL, description TEXT, region TEXT, country TEXT,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cooperatives TO authenticated;
GRANT SELECT ON public.cooperatives TO anon;
GRANT ALL ON public.cooperatives TO service_role;
ALTER TABLE public.cooperatives ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER coops_updated BEFORE UPDATE ON public.cooperatives FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.cooperative_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cooperative_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.cooperative_members TO authenticated;
GRANT SELECT ON public.cooperative_members TO anon;
GRANT ALL ON public.cooperative_members TO service_role;
ALTER TABLE public.cooperative_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.cooperative_join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooperative_id UUID NOT NULL REFERENCES public.cooperatives(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status public.join_status NOT NULL DEFAULT 'pending',
  message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cooperative_id, user_id, status)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cooperative_join_requests TO authenticated;
GRANT ALL ON public.cooperative_join_requests TO service_role;
ALTER TABLE public.cooperative_join_requests ENABLE ROW LEVEL SECURITY;

-- LISTINGS
CREATE TABLE public.listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cooperative_id UUID REFERENCES public.cooperatives(id) ON DELETE SET NULL,
  title TEXT NOT NULL, description TEXT, category TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg',
  price_cfa INTEGER NOT NULL CHECK (price_cfa >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  region TEXT, image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.listings TO authenticated;
GRANT SELECT ON public.listings TO anon;
GRANT ALL ON public.listings TO service_role;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER listings_updated BEFORE UPDATE ON public.listings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- CART
CREATE TABLE public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, listing_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;
GRANT ALL ON public.cart_items TO service_role;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

-- ORDERS + ITEMS (create both first, then all policies)
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status public.order_status NOT NULL DEFAULT 'pending',
  total_cfa INTEGER NOT NULL DEFAULT 0,
  delivery_address TEXT, notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER orders_updated BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cfa INTEGER NOT NULL CHECK (unit_price_cfa >= 0),
  title_snapshot TEXT NOT NULL
);
GRANT SELECT, INSERT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- REVIEWS
CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (listing_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT SELECT ON public.reviews TO anon;
GRANT ALL ON public.reviews TO service_role;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- NOTIFICATIONS
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT, link TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- POLICIES (all created after all tables exist)
CREATE POLICY "profiles read" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "profiles insert own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "roles read own" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "roles admin read" ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "roles admin manage" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE POLICY "coops read" ON public.cooperatives FOR SELECT USING (true);
CREATE POLICY "coops insert" ON public.cooperatives FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "coops update" ON public.cooperatives FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "coops delete" ON public.cooperatives FOR DELETE TO authenticated
  USING (auth.uid() = owner_id OR public.has_role(auth.uid(),'admin'));

CREATE POLICY "members read" ON public.cooperative_members FOR SELECT USING (true);
CREATE POLICY "members owner insert" ON public.cooperative_members FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.cooperatives c WHERE c.id = cooperative_id AND c.owner_id = auth.uid()));
CREATE POLICY "members delete" ON public.cooperative_members FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.cooperatives c WHERE c.id = cooperative_id AND c.owner_id = auth.uid()));

CREATE POLICY "join read" ON public.cooperative_join_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.cooperatives c WHERE c.id = cooperative_id AND c.owner_id = auth.uid()));
CREATE POLICY "join insert self" ON public.cooperative_join_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "join owner update" ON public.cooperative_join_requests FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.cooperatives c WHERE c.id = cooperative_id AND c.owner_id = auth.uid()));

CREATE POLICY "listings read" ON public.listings FOR SELECT USING (true);
CREATE POLICY "listings insert" ON public.listings FOR INSERT TO authenticated WITH CHECK (auth.uid() = seller_id);
CREATE POLICY "listings update" ON public.listings FOR UPDATE TO authenticated
  USING (auth.uid() = seller_id OR public.has_role(auth.uid(),'admin')
    OR (cooperative_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.cooperatives c WHERE c.id = cooperative_id AND c.owner_id = auth.uid())));
CREATE POLICY "listings delete" ON public.listings FOR DELETE TO authenticated
  USING (auth.uid() = seller_id OR public.has_role(auth.uid(),'admin'));

CREATE POLICY "cart own" ON public.cart_items FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "orders read" ON public.orders FOR SELECT TO authenticated
  USING (buyer_id = auth.uid() OR public.has_role(auth.uid(),'admin')
    OR EXISTS (SELECT 1 FROM public.order_items oi JOIN public.listings l ON l.id=oi.listing_id
               WHERE oi.order_id = orders.id AND l.seller_id = auth.uid()));
CREATE POLICY "orders insert" ON public.orders FOR INSERT TO authenticated WITH CHECK (buyer_id = auth.uid());
CREATE POLICY "orders update" ON public.orders FOR UPDATE TO authenticated
  USING (buyer_id = auth.uid() OR public.has_role(auth.uid(),'admin')
    OR EXISTS (SELECT 1 FROM public.order_items oi JOIN public.listings l ON l.id=oi.listing_id
               WHERE oi.order_id = orders.id AND l.seller_id = auth.uid()));

CREATE POLICY "order items read" ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (
    o.buyer_id = auth.uid() OR public.has_role(auth.uid(),'admin')
    OR EXISTS (SELECT 1 FROM public.listings l WHERE l.id = order_items.listing_id AND l.seller_id = auth.uid())
  )));
CREATE POLICY "order items insert" ON public.order_items FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.buyer_id = auth.uid()));

CREATE POLICY "reviews read" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "reviews insert" ON public.reviews FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "reviews update" ON public.reviews FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE POLICY "reviews delete" ON public.reviews FOR DELETE TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE POLICY "notif read own" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "notif update own" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid());
CREATE POLICY "notif insert" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

-- Signup trigger: first user = admin, all users = customer
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE is_first boolean;
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email));
  SELECT NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role='admin') INTO is_first;
  IF is_first THEN INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id,'admin'); END IF;
  INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id,'customer') ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Notification triggers
CREATE OR REPLACE FUNCTION public.notify_order_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Commande passée','Votre commande a été enregistrée.','/orders');
  ELSIF TG_OP='UPDATE' AND NEW.status<>OLD.status THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.buyer_id,'Commande mise à jour','Statut : '||NEW.status::text,'/orders');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER orders_notify AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_order_status();

CREATE OR REPLACE FUNCTION public.notify_join_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner UUID; coop_name TEXT;
BEGIN
  SELECT owner_id,name INTO owner,coop_name FROM public.cooperatives WHERE id=NEW.cooperative_id;
  IF TG_OP='INSERT' THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(owner,'Nouvelle demande d''adhésion','Demande pour '||coop_name,'/cooperatives/'||NEW.cooperative_id);
  ELSIF TG_OP='UPDATE' AND NEW.status<>OLD.status THEN
    INSERT INTO public.notifications(user_id,title,body,link)
    VALUES(NEW.user_id,'Demande '||NEW.status::text,'Coopérative '||coop_name,'/cooperatives/'||NEW.cooperative_id);
    IF NEW.status='approved' THEN
      INSERT INTO public.cooperative_members(cooperative_id,user_id) VALUES(NEW.cooperative_id,NEW.user_id) ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER join_requests_notify AFTER INSERT OR UPDATE ON public.cooperative_join_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_join_request();
