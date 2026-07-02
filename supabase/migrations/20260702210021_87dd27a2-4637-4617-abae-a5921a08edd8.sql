-- profiles: add language + ensure region/country
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'fr' CHECK (language IN ('fr','en')),
  ADD COLUMN IF NOT EXISTS region TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'Cameroun';

-- training upgrades
ALTER TABLE public.training_modules
  ADD COLUMN IF NOT EXISTS chapters JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS quiz JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.training_enrollments
  ADD COLUMN IF NOT EXISTS certificate_issued_at TIMESTAMPTZ;

-- market_prices
CREATE TABLE IF NOT EXISTS public.market_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product TEXT NOT NULL,
  category TEXT,
  region TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg',
  price_fcfa INTEGER NOT NULL CHECK (price_fcfa >= 0),
  trend TEXT NOT NULL DEFAULT 'stable' CHECK (trend IN ('up','down','stable')),
  delta_pct NUMERIC(5,2) DEFAULT 0,
  source TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.market_prices TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.market_prices TO authenticated;
GRANT ALL ON public.market_prices TO service_role;
ALTER TABLE public.market_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "prices readable by all" ON public.market_prices FOR SELECT USING (true);
CREATE POLICY "admins manage prices" ON public.market_prices FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- credit_applications
CREATE TABLE IF NOT EXISTS public.credit_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_fcfa INTEGER NOT NULL CHECK (amount_fcfa > 0),
  purpose TEXT NOT NULL,
  term_months INTEGER NOT NULL CHECK (term_months BETWEEN 1 AND 60),
  monthly_income_fcfa INTEGER,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','review','approved','rejected','disbursed')),
  decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.credit_applications TO authenticated;
GRANT ALL ON public.credit_applications TO service_role;
ALTER TABLE public.credit_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own credit apps" ON public.credit_applications FOR SELECT TO authenticated
  USING (auth.uid()=user_id OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "create own credit app" ON public.credit_applications FOR INSERT TO authenticated
  WITH CHECK (auth.uid()=user_id);
CREATE POLICY "admins update credit" ON public.credit_applications FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_credit_updated BEFORE UPDATE ON public.credit_applications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- agribot_conversations
CREATE TABLE IF NOT EXISTS public.agribot_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Nouvelle conversation',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agribot_conversations TO authenticated;
GRANT ALL ON public.agribot_conversations TO service_role;
ALTER TABLE public.agribot_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own conv" ON public.agribot_conversations FOR ALL TO authenticated
  USING (auth.uid()=user_id) WITH CHECK (auth.uid()=user_id);
CREATE TRIGGER trg_conv_updated BEFORE UPDATE ON public.agribot_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- agribot_messages
CREATE TABLE IF NOT EXISTS public.agribot_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.agribot_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.agribot_messages TO authenticated;
GRANT ALL ON public.agribot_messages TO service_role;
ALTER TABLE public.agribot_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own msgs" ON public.agribot_messages FOR SELECT TO authenticated
  USING (auth.uid()=user_id);
CREATE POLICY "insert own msgs" ON public.agribot_messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid()=user_id);
CREATE INDEX IF NOT EXISTS idx_agribot_msgs_conv ON public.agribot_messages(conversation_id, created_at);

-- focal_points
CREATE TABLE IF NOT EXISTS public.focal_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cooperative_id UUID REFERENCES public.cooperatives(id) ON DELETE SET NULL,
  region TEXT NOT NULL,
  phone TEXT,
  assigned_producers INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.focal_points TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.focal_points TO authenticated;
GRANT ALL ON public.focal_points TO service_role;
ALTER TABLE public.focal_points ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fp read" ON public.focal_points FOR SELECT USING (true);
CREATE POLICY "fp admin manage" ON public.focal_points FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "fp coop owner manage" ON public.focal_points FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.cooperatives c WHERE c.id=focal_points.cooperative_id AND c.owner_id=auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.cooperatives c WHERE c.id=focal_points.cooperative_id AND c.owner_id=auth.uid()));
CREATE TRIGGER trg_fp_updated BEFORE UPDATE ON public.focal_points
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- seed some market prices
INSERT INTO public.market_prices (product, category, region, unit, price_fcfa, trend, delta_pct, source) VALUES
  ('Maïs','Céréales','Adamaoua','kg', 350,'up',    4.5, 'Marché de Ngaoundéré'),
  ('Mil','Céréales','Nord','kg',      420,'stable',0.0, 'Marché de Garoua'),
  ('Manioc','Tubercules','Centre','kg',180,'down', -2.1,'Marché Mokolo'),
  ('Tomate','Légumes','Ouest','kg',   600,'up',    8.3, 'Marché de Bafoussam'),
  ('Oignon','Légumes','Extrême-Nord','kg', 750,'up', 5.0, 'Marché de Maroua'),
  ('Cacao','Rente','Sud','kg',       1450,'stable',1.0, 'Cocoa Board'),
  ('Café Arabica','Rente','Ouest','kg', 2100,'up', 6.2, 'ONCC'),
  ('Arachide','Légumineuses','Adamaoua','kg', 800,'down',-1.5,'Marché de Meiganga'),
  ('Haricot','Légumineuses','Ouest','kg', 950,'stable',0.5,'Marché de Foumban'),
  ('Riz local','Céréales','Nord','kg', 500,'up', 3.0,'SEMRY'),
  ('Plantain','Fruits','Littoral','régime', 3500,'stable',0.0,'Marché de Douala'),
  ('Poulet fermier','Élevage','Centre','unité', 4500,'up', 2.5,'Marché Mvog-Mbi');
