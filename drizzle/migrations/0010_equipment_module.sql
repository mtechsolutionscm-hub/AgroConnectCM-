CREATE TABLE public.equipment_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, country text DEFAULT 'Chine', city text,
  contact_email text, phone text, website text,
  categories text[] NOT NULL DEFAULT '{}', logo_url text,
  commercial_info text, sale_conditions text, lead_time text, warranty text, spare_parts text,
  status text NOT NULL DEFAULT 'a_verifier' CHECK (status IN ('actif','inactif','a_verifier')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, generic_name text,
  category text NOT NULL, filiere text, need_type text,
  description text, usage text, products text[] NOT NULL DEFAULT '{}',
  capacity text, power text, power_source text, voltage text, dimensions text, weight text,
  price_cfa integer, availability text DEFAULT 'sur_commande', lead_time text,
  origin text DEFAULT 'Chine', warranty text, spare_parts text, delivery_info text,
  images text[] NOT NULL DEFAULT '{}',
  supplier_id uuid REFERENCES public.equipment_suppliers(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'brouillon' CHECK (status IN ('brouillon','publie','indisponible','archive')),
  featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.equipment_quote_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  equipment_id uuid REFERENCES public.equipment(id) ON DELETE SET NULL,
  equipment_name text NOT NULL, org_name text, contact_name text NOT NULL, contact_phone text NOT NULL, contact_email text,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0), filiere text, capacity text,
  region text, city text, budget_cfa integer,
  needs_installation boolean NOT NULL DEFAULT false, needs_training boolean NOT NULL DEFAULT false, needs_delivery boolean NOT NULL DEFAULT true,
  notes text,
  status text NOT NULL DEFAULT 'nouvelle' CHECK (status IN ('nouvelle','en_traitement','devis_envoye','acceptee','refusee','cloturee')),
  admin_response text, quoted_price_cfa integer,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.equipment_favorites (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, equipment_id)
);

GRANT SELECT ON public.equipment, public.equipment_suppliers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.equipment, public.equipment_suppliers, public.equipment_quote_requests, public.equipment_favorites TO authenticated;
GRANT ALL ON public.equipment, public.equipment_suppliers, public.equipment_quote_requests, public.equipment_favorites TO service_role;

ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_quote_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_favorites ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.equip_is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
$$;
GRANT EXECUTE ON FUNCTION public.equip_is_admin() TO anon, authenticated;

CREATE POLICY "equip public read" ON public.equipment FOR SELECT TO anon, authenticated USING (status IN ('publie','indisponible') OR public.equip_is_admin());
CREATE POLICY "equip admin write" ON public.equipment FOR ALL TO authenticated USING (public.equip_is_admin()) WITH CHECK (public.equip_is_admin());
CREATE POLICY "supp public read" ON public.equipment_suppliers FOR SELECT TO anon, authenticated USING (status = 'actif' OR public.equip_is_admin());
CREATE POLICY "supp admin write" ON public.equipment_suppliers FOR ALL TO authenticated USING (public.equip_is_admin()) WITH CHECK (public.equip_is_admin());
CREATE POLICY "quote own insert" ON public.equipment_quote_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = 'nouvelle');
CREATE POLICY "quote own or admin read" ON public.equipment_quote_requests FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.equip_is_admin());
CREATE POLICY "quote admin update" ON public.equipment_quote_requests FOR UPDATE TO authenticated USING (public.equip_is_admin()) WITH CHECK (public.equip_is_admin());
CREATE POLICY "quote admin delete" ON public.equipment_quote_requests FOR DELETE TO authenticated USING (public.equip_is_admin());
CREATE POLICY "fav own" ON public.equipment_favorites FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.equip_touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER equip_touch BEFORE UPDATE ON public.equipment FOR EACH ROW EXECUTE FUNCTION public.equip_touch();
CREATE TRIGGER quote_touch BEFORE UPDATE ON public.equipment_quote_requests FOR EACH ROW EXECUTE FUNCTION public.equip_touch();

INSERT INTO public.equipment (name, category, need_type, description, products, images, status, featured) VALUES
('pH-mètre de sol','mesure','mesure','Mesure du pH du sol pour adapter les amendements et les cultures.','{sol}','{/equipment/img_p1_1.jpg}','publie',true),
('Humidimètre du sol','mesure','mesure','Mesure de l''humidité du sol pour piloter l''irrigation.','{sol}','{/equipment/img_p1_2.jpg}','publie',true),
('Semoir semi-mécanisé','production','production','Semis des cultures avec un espacement régulier.','{maïs,arachide,haricot}','{/equipment/img_p1_3.jpg}','publie',true),
('Casse-cacao / ouvreuse de cabosses','cacao','post_recolte','Ouverture et préparation des cabosses de cacao.','{cacao}','{/equipment/img_p2_1.jpg}','publie',true),
('Égreneuse / décortiqueuse de maïs','recolte','post_recolte','Égrenage du maïs et séparation des grains.','{maïs}','{/equipment/img_p2_2.jpg}','publie',true),
('Nettoyeur / trieur de grains','recolte','post_recolte','Nettoyage et tri des grains avant stockage ou vente.','{maïs,riz,sorgho,mil}','{/equipment/img_p2_3.jpg}','publie',true),
('Séchoir solaire','recolte','post_recolte','Séchage des produits agricoles pour réduire les pertes après récolte.','{cacao,fruits,manioc,céréales}','{/equipment/img_p2_4.jpg}','publie',true),
('Moulin / broyeur de grains','transformation','transformation','Broyage et mouture des céréales.','{maïs,mil,sorgho,riz}','{/equipment/img_p3_1.jpg}','publie',true),
('Décortiqueuse d''arachide','huilerie','transformation','Décorticage des arachides.','{arachide}','{/equipment/img_p3_2.jpg}','publie',true),
('Broyeur de cacao','cacao','transformation','Broyage des fèves de cacao.','{cacao}','{/equipment/img_p3_3.jpg}','publie',true),
('Pulpeuse de fruits','fruits','transformation','Pulpage et préparation de jus et purées.','{fruits}','{/equipment/img_p3_4.jpg}','publie',true),
('Mélangeur / pétrin','boulangerie','transformation','Mélange et préparation agroalimentaire (pâtes, farines).','{farine}','{/equipment/img_p4_1.jpg}','publie',true);

INSERT INTO public.equipment (name, category, need_type, products, status)
SELECT n, c, t, '{}', 'publie' FROM (VALUES
('Semoir manuel','production','production'),('Planteuse','production','production'),('Motoculteur','production','production'),('Motopompe','production','production'),
('Pulvérisateur manuel','production','production'),('Pulvérisateur à dos motorisé','production','production'),('Pulvérisateur électrique','production','production'),('Débroussailleuse','production','production'),
('Kit d''irrigation goutte-à-goutte','production','production'),('Kit d''irrigation solaire','production','production'),('Pompe solaire','production','production'),('Réservoirs d''eau','production','production'),
('Analyseur NPK portable','mesure','mesure'),('Testeur de température du sol','mesure','mesure'),('Conductimètre / mesure de salinité','mesure','mesure'),('Thermomètre agricole','mesure','mesure'),('Pluviomètre','mesure','mesure'),('Station météo agricole compacte','mesure','mesure'),('Capteur d''humidité du sol','mesure','mesure'),
('Batteuse','recolte','post_recolte'),('Calibreuse','recolte','post_recolte'),('Séchoir électrique','recolte','post_recolte'),('Tamis mécanique','recolte','post_recolte'),('Balance électronique','recolte','post_recolte'),('Humidimètre pour céréales','recolte','post_recolte'),('Tables de tri','recolte','post_recolte'),
('Caisses de fermentation','cacao','post_recolte'),('Séchoir à cacao','cacao','post_recolte'),('Trieuse de fèves','cacao','post_recolte'),('Torréfacteur de cacao','cacao','transformation'),('Presse à beurre de cacao','cacao','transformation'),
('Râpeuse de manioc','transformation','transformation'),('Presse à manioc','transformation','transformation'),('Éplucheuse','transformation','transformation'),('Machine à gari','transformation','transformation'),('Moulin à maïs','transformation','transformation'),('Moulin à riz','transformation','transformation'),('Broyeur multifonction','transformation','transformation'),('Concasseur','transformation','transformation'),
('Torréfacteur','huilerie','transformation'),('Presse à huile d''arachide','huilerie','transformation'),('Filtre-presse à huile','huilerie','transformation'),('Réservoir de stockage d''huile','huilerie','transformation'),
('Presse à jus','fruits','transformation'),('Extracteur de jus','fruits','transformation'),('Pasteurisateur','fruits','transformation'),('Séchoir à fruits','fruits','transformation'),('Machine à confiture','fruits','transformation'),('Remplisseuse / boucheuse','fruits','conditionnement'),
('Four rotatif de petite capacité','boulangerie','transformation'),('Four électrique ou à gaz','boulangerie','transformation'),('Machine à biscuits','boulangerie','transformation'),('Machine à gâteaux','boulangerie','transformation'),('Machine à beignets','boulangerie','transformation'),('Machine à pain','boulangerie','transformation'),
('Soudeuse de sachets','packaging','conditionnement'),('Machine d''emballage sous vide','packaging','conditionnement'),('Ensacheuse','packaging','conditionnement'),('Doseuse','packaging','conditionnement'),('Remplisseuse','packaging','conditionnement'),('Capsuleuse','packaging','conditionnement'),('Étiqueteuse','packaging','conditionnement'),('Imprimante d''étiquettes','packaging','conditionnement'),('Machine de datage','packaging','conditionnement'),('Sachets et emballages alimentaires','packaging','conditionnement')
) v(n,c,t);