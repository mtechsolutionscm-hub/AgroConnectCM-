
ALTER TABLE public.product_catalog
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS image_urls text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS reference_price_cfa integer,
  ADD COLUMN IF NOT EXISTS default_unit_label text;

CREATE POLICY "product_catalog admin write"
  ON public.product_catalog FOR ALL
  TO authenticated
  USING (private.has_role(auth.uid(), 'admin'))
  WITH CHECK (private.has_role(auth.uid(), 'admin'));

-- Seed images + descriptions + reference prices
UPDATE public.product_catalog SET
  image_url = '/__l5e/assets-v1/2e4c752f-5478-44d3-8fd0-7a1e7b93d1cd/oignon-1.jpg',
  image_urls = ARRAY['/__l5e/assets-v1/2e4c752f-5478-44d3-8fd0-7a1e7b93d1cd/oignon-1.jpg','/__l5e/assets-v1/178ed0d9-c789-4d8b-b806-cfaa3ed3b3e7/oignon-2.jpg'],
  description = 'Oignon rouge violacé cultivé dans le Nord et l''Extrême-Nord du Cameroun. Bulbes fermes et brillants, vendus en tas ou en sacs filets de 25 à 50 kg. Se conserve au sec 2 à 3 mois.',
  reference_price_cfa = 800,
  default_unit_label = 'kg'
WHERE slug='oignon';

UPDATE public.product_catalog SET
  image_url = '/__l5e/assets-v1/0ac99397-f5c9-432c-9a65-c037cde5ad2c/igname-1.jpg',
  image_urls = ARRAY['/__l5e/assets-v1/0ac99397-f5c9-432c-9a65-c037cde5ad2c/igname-1.jpg'],
  description = 'Igname du grenier de l''Adamaoua et du Centre. Tubercules longs à chair blanche, riches en amidon. Idéal pour bouillies, foufou et pilé. Conservation 2 mois en cave sèche.',
  reference_price_cfa = 1200,
  default_unit_label = 'kg'
WHERE slug='igname';

UPDATE public.product_catalog SET
  image_url = '/__l5e/assets-v1/246bcda7-2114-43a0-b077-3f2e46b43f8a/patate-douce-1.jpg',
  image_urls = ARRAY['/__l5e/assets-v1/246bcda7-2114-43a0-b077-3f2e46b43f8a/patate-douce-1.jpg'],
  description = 'Patate douce à chair orangée, variété locale à haute teneur en vitamine A. Récoltée dans l''Ouest et le Nord-Ouest. Vendue en tas ou sacs filets de 50 kg.',
  reference_price_cfa = 700,
  default_unit_label = 'kg'
WHERE slug='patate-douce';

UPDATE public.product_catalog SET
  image_url = '/__l5e/assets-v1/0978c450-6168-48c0-a3c0-a2a7ee8b2bfb/mais-jaune-1.jpg',
  image_urls = ARRAY['/__l5e/assets-v1/0978c450-6168-48c0-a3c0-a2a7ee8b2bfb/mais-jaune-1.jpg','/__l5e/assets-v1/7e4f16c7-f59b-4d1c-995e-e738cb119dbf/mais-blanc-1.jpg'],
  description = 'Maïs grain jaune et blanc, séché et vanné. Origine Adamaoua, Nord et Ouest. Sacs de 100 kg (grade export) ou en détail. Taux d''humidité < 14 %.',
  reference_price_cfa = 400,
  default_unit_label = 'kg (sac 100 kg disponible)'
WHERE slug='mais';

UPDATE public.product_catalog SET
  image_url = '/__l5e/assets-v1/da0cd39c-627d-41ff-97f8-0293ae34d2cb/haricot-1.jpg',
  image_urls = ARRAY['/__l5e/assets-v1/da0cd39c-627d-41ff-97f8-0293ae34d2cb/haricot-1.jpg'],
  description = 'Haricot en grains — variétés locales : rouge (2000 FCFA/kg), blanc (1800), œil noir (1600), coco (1800), mexicain (1900). Trié et séché, prêt à cuire. Bassins Ouest, Nord-Ouest et Adamaoua.',
  reference_price_cfa = 1800,
  default_unit_label = 'kg'
WHERE slug='haricot';

UPDATE public.product_catalog SET
  image_url = '/__l5e/assets-v1/df859c8e-0aa8-4aba-affa-571f4cd01ce2/riz-1.jpg',
  image_urls = ARRAY['/__l5e/assets-v1/df859c8e-0aa8-4aba-affa-571f4cd01ce2/riz-1.jpg'],
  description = 'Riz local — variétés : Bijoux (1000–1200 FCFA/kg), Parfumé (1400–1500), Cassé (700–800). Riz paddy usiné, blanchi, sacs de 50 kg. Producteurs SEMRY (Nord) et vallées du Noun.',
  reference_price_cfa = 1200,
  default_unit_label = 'kg'
WHERE slug='riz';

UPDATE public.product_catalog SET
  image_url = '/__l5e/assets-v1/cfab70ab-95e8-4de6-965d-1d9fff0810e9/miel-1.jpg',
  image_urls = ARRAY['/__l5e/assets-v1/cfab70ab-95e8-4de6-965d-1d9fff0810e9/miel-1.jpg'],
  description = 'Miel naturel non chauffé, apiculteurs de l''Adamaoua, du Nord-Ouest et de l''Ouest. Disponible en bocaux (500 g, 1 kg), pots plastiques (5 kg) et rayons de cire. Récolte de saison sèche.',
  reference_price_cfa = 3500,
  default_unit_label = 'bocal 1 kg'
WHERE slug='miel';
