CREATE TABLE IF NOT EXISTS public.geo_regions (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.geo_departments (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  region_code TEXT NOT NULL REFERENCES public.geo_regions(code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (region_code, name)
);
CREATE INDEX IF NOT EXISTS idx_geo_departments_region ON public.geo_departments(region_code);
CREATE TABLE IF NOT EXISTS public.geo_communes (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department_code TEXT NOT NULL REFERENCES public.geo_departments(code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_geo_communes_department ON public.geo_communes(department_code);
CREATE TABLE IF NOT EXISTS public.product_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  name_en TEXT,
  name_local TEXT,
  category TEXT NOT NULL,
  unit_default TEXT NOT NULL DEFAULT 'kg',
  season_start_month SMALLINT,
  season_end_month SMALLINT,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_catalog_category ON public.product_catalog(category);

GRANT SELECT ON public.geo_regions TO anon, authenticated;
GRANT ALL ON public.geo_regions TO service_role;
GRANT SELECT ON public.geo_departments TO anon, authenticated;
GRANT ALL ON public.geo_departments TO service_role;
GRANT SELECT ON public.geo_communes TO anon, authenticated;
GRANT ALL ON public.geo_communes TO service_role;
GRANT SELECT ON public.product_catalog TO anon, authenticated;
GRANT ALL ON public.product_catalog TO service_role;

ALTER TABLE public.geo_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geo_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geo_communes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_catalog ENABLE ROW LEVEL SECURITY;

CREATE POLICY "geo_regions readable" ON public.geo_regions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "geo_departments readable" ON public.geo_departments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "geo_communes readable" ON public.geo_communes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "product_catalog readable" ON public.product_catalog FOR SELECT TO anon, authenticated USING (true);

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS region_code TEXT REFERENCES public.geo_regions(code),
  ADD COLUMN IF NOT EXISTS department_code TEXT REFERENCES public.geo_departments(code),
  ADD COLUMN IF NOT EXISTS commune_code TEXT REFERENCES public.geo_communes(code),
  ADD COLUMN IF NOT EXISTS product_catalog_id UUID REFERENCES public.product_catalog(id);
CREATE INDEX IF NOT EXISTS idx_listings_region ON public.listings(region_code);
CREATE INDEX IF NOT EXISTS idx_listings_department ON public.listings(department_code);
CREATE INDEX IF NOT EXISTS idx_listings_commune ON public.listings(commune_code);
CREATE INDEX IF NOT EXISTS idx_listings_product ON public.listings(product_catalog_id);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS region_code TEXT REFERENCES public.geo_regions(code),
  ADD COLUMN IF NOT EXISTS department_code TEXT REFERENCES public.geo_departments(code),
  ADD COLUMN IF NOT EXISTS commune_code TEXT REFERENCES public.geo_communes(code);

ALTER TABLE public.market_prices
  ADD COLUMN IF NOT EXISTS region_code TEXT REFERENCES public.geo_regions(code),
  ADD COLUMN IF NOT EXISTS product_catalog_id UUID REFERENCES public.product_catalog(id);

INSERT INTO public.geo_regions(code,name) VALUES
  ('AD','Adamaoua'),('CE','Centre'),('ES','Est'),('EN','Extrême-Nord'),
  ('LT','Littoral'),('NO','Nord'),('NW','Nord-Ouest'),('OU','Ouest'),
  ('SU','Sud'),('SW','Sud-Ouest')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.geo_departments(code,name,region_code) VALUES
  ('AD_DJEREM','Djérem','AD'),('AD_FARO_DEO','Faro-et-Déo','AD'),('AD_MAYO_BANYO','Mayo-Banyo','AD'),
  ('AD_MBERE','Mbéré','AD'),('AD_VINA','Vina','AD'),
  ('CE_HAUTE_SANAGA','Haute-Sanaga','CE'),('CE_LEKIE','Lékié','CE'),('CE_MBAM_INOUBOU','Mbam-et-Inoubou','CE'),
  ('CE_MBAM_KIM','Mbam-et-Kim','CE'),('CE_MEFOU_AFAMBA','Méfou-et-Afamba','CE'),('CE_MEFOU_AKONO','Méfou-et-Akono','CE'),
  ('CE_MFOUNDI','Mfoundi','CE'),('CE_NYONG_KELLE','Nyong-et-Kéllé','CE'),('CE_NYONG_MFOUMOU','Nyong-et-Mfoumou','CE'),
  ('CE_NYONG_SOO','Nyong-et-So''o','CE'),
  ('ES_BOUMBA_NGOKO','Boumba-et-Ngoko','ES'),('ES_HAUT_NYONG','Haut-Nyong','ES'),('ES_KADEY','Kadey','ES'),('ES_LOM_DJEREM','Lom-et-Djérem','ES'),
  ('EN_DIAMARE','Diamaré','EN'),('EN_LOGONE_CHARI','Logone-et-Chari','EN'),('EN_MAYO_DANAY','Mayo-Danay','EN'),
  ('EN_MAYO_KANI','Mayo-Kani','EN'),('EN_MAYO_SAVA','Mayo-Sava','EN'),('EN_MAYO_TSANAGA','Mayo-Tsanaga','EN'),
  ('LT_MOUNGO','Moungo','LT'),('LT_NKAM','Nkam','LT'),('LT_SANAGA_MARITIME','Sanaga-Maritime','LT'),('LT_WOURI','Wouri','LT'),
  ('NO_BENOUE','Bénoué','NO'),('NO_FARO','Faro','NO'),('NO_MAYO_LOUTI','Mayo-Louti','NO'),('NO_MAYO_REY','Mayo-Rey','NO'),
  ('NW_BOYO','Boyo','NW'),('NW_BUI','Bui','NW'),('NW_DONGA_MANTUNG','Donga-Mantung','NW'),('NW_MENCHUM','Menchum','NW'),
  ('NW_MEZAM','Mezam','NW'),('NW_MOMO','Momo','NW'),('NW_NGOKETUNJIA','Ngo-Ketunjia','NW'),
  ('OU_BAMBOUTOS','Bamboutos','OU'),('OU_HAUT_NKAM','Haut-Nkam','OU'),('OU_HAUTS_PLATEAUX','Hauts-Plateaux','OU'),
  ('OU_KOUNG_KHI','Koung-Khi','OU'),('OU_MENOUA','Menoua','OU'),('OU_MIFI','Mifi','OU'),('OU_NDE','Ndé','OU'),('OU_NOUN','Noun','OU'),
  ('SU_DJA_LOBO','Dja-et-Lobo','SU'),('SU_MVILA','Mvila','SU'),('SU_OCEAN','Océan','SU'),('SU_VALLEE_NTEM','Vallée-du-Ntem','SU'),
  ('SW_FAKO','Fako','SW'),('SW_KOUPE_MANENGOUBA','Koupé-Manengouba','SW'),('SW_LEBIALEM','Lebialem','SW'),
  ('SW_MANYU','Manyu','SW'),('SW_MEME','Meme','SW'),('SW_NDIAN','Ndian','SW')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.geo_communes(code,name,department_code) VALUES
  ('AD_DJEREM_01','Tibati','AD_DJEREM'),('AD_DJEREM_02','Ngaoundal','AD_DJEREM'),
  ('AD_FARO_DEO_01','Tignère','AD_FARO_DEO'),('AD_FARO_DEO_02','Galim-Tignère','AD_FARO_DEO'),
  ('AD_FARO_DEO_03','Kontcha','AD_FARO_DEO'),('AD_FARO_DEO_04','Mayo-Baléo','AD_FARO_DEO'),
  ('AD_MAYO_BANYO_01','Banyo','AD_MAYO_BANYO'),('AD_MAYO_BANYO_02','Bankim','AD_MAYO_BANYO'),('AD_MAYO_BANYO_03','Mayo-Darlé','AD_MAYO_BANYO'),
  ('AD_MBERE_01','Meiganga','AD_MBERE'),('AD_MBERE_02','Djohong','AD_MBERE'),('AD_MBERE_03','Dir','AD_MBERE'),('AD_MBERE_04','Ngaoui','AD_MBERE'),
  ('AD_VINA_01','Ngaoundéré','AD_VINA'),('AD_VINA_02','Belel','AD_VINA'),('AD_VINA_03','Mbé','AD_VINA'),
  ('AD_VINA_04','Nganha','AD_VINA'),('AD_VINA_05','Nyambaka','AD_VINA'),('AD_VINA_06','Martap','AD_VINA'),
  ('CE_HAUTE_SANAGA_01','Nanga-Eboko','CE_HAUTE_SANAGA'),('CE_HAUTE_SANAGA_02','Bibey','CE_HAUTE_SANAGA'),
  ('CE_HAUTE_SANAGA_03','Lembe-Yezoum','CE_HAUTE_SANAGA'),('CE_HAUTE_SANAGA_04','Mbandjock','CE_HAUTE_SANAGA'),
  ('CE_HAUTE_SANAGA_05','Minta','CE_HAUTE_SANAGA'),('CE_HAUTE_SANAGA_06','Nkoteng','CE_HAUTE_SANAGA'),('CE_HAUTE_SANAGA_07','Nsem','CE_HAUTE_SANAGA'),
  ('CE_LEKIE_01','Monatélé','CE_LEKIE'),('CE_LEKIE_02','Batchenga','CE_LEKIE'),('CE_LEKIE_03','Ebebda','CE_LEKIE'),
  ('CE_LEKIE_04','Elig-Mfomo','CE_LEKIE'),('CE_LEKIE_05','Evodoula','CE_LEKIE'),('CE_LEKIE_06','Lobo','CE_LEKIE'),
  ('CE_LEKIE_07','Obala','CE_LEKIE'),('CE_LEKIE_08','Okola','CE_LEKIE'),('CE_LEKIE_09','Sa''a','CE_LEKIE'),
  ('CE_MBAM_INOUBOU_01','Bafia','CE_MBAM_INOUBOU'),('CE_MBAM_INOUBOU_02','Bokito','CE_MBAM_INOUBOU'),('CE_MBAM_INOUBOU_03','Deuk','CE_MBAM_INOUBOU'),
  ('CE_MBAM_INOUBOU_04','Kiiki','CE_MBAM_INOUBOU'),('CE_MBAM_INOUBOU_05','Kon-Yambetta','CE_MBAM_INOUBOU'),('CE_MBAM_INOUBOU_06','Makénéné','CE_MBAM_INOUBOU'),
  ('CE_MBAM_INOUBOU_07','Ndikiniméki','CE_MBAM_INOUBOU'),('CE_MBAM_INOUBOU_08','Nitoukou','CE_MBAM_INOUBOU'),('CE_MBAM_INOUBOU_09','Ombessa','CE_MBAM_INOUBOU'),
  ('CE_MBAM_KIM_01','Ntui','CE_MBAM_KIM'),('CE_MBAM_KIM_02','Mbangassina','CE_MBAM_KIM'),('CE_MBAM_KIM_03','Ngambe-Tikar','CE_MBAM_KIM'),
  ('CE_MBAM_KIM_04','Ngoro','CE_MBAM_KIM'),('CE_MBAM_KIM_05','Yoko','CE_MBAM_KIM'),
  ('CE_MEFOU_AFAMBA_01','Mfou','CE_MEFOU_AFAMBA'),('CE_MEFOU_AFAMBA_02','Afanloum','CE_MEFOU_AFAMBA'),('CE_MEFOU_AFAMBA_03','Assamba','CE_MEFOU_AFAMBA'),
  ('CE_MEFOU_AFAMBA_04','Awae','CE_MEFOU_AFAMBA'),('CE_MEFOU_AFAMBA_05','Edzendouan','CE_MEFOU_AFAMBA'),('CE_MEFOU_AFAMBA_06','Esse','CE_MEFOU_AFAMBA'),
  ('CE_MEFOU_AFAMBA_07','Nkolafamba','CE_MEFOU_AFAMBA'),('CE_MEFOU_AFAMBA_08','Olanguina','CE_MEFOU_AFAMBA'),('CE_MEFOU_AFAMBA_09','Soa','CE_MEFOU_AFAMBA'),
  ('CE_MEFOU_AKONO_01','Ngoumou','CE_MEFOU_AKONO'),('CE_MEFOU_AKONO_02','Akono','CE_MEFOU_AKONO'),
  ('CE_MEFOU_AKONO_03','Bikok','CE_MEFOU_AKONO'),('CE_MEFOU_AKONO_04','Mbankomo','CE_MEFOU_AKONO'),
  ('CE_MFOUNDI_01','Yaoundé I','CE_MFOUNDI'),('CE_MFOUNDI_02','Yaoundé II','CE_MFOUNDI'),('CE_MFOUNDI_03','Yaoundé III','CE_MFOUNDI'),
  ('CE_MFOUNDI_04','Yaoundé IV','CE_MFOUNDI'),('CE_MFOUNDI_05','Yaoundé V','CE_MFOUNDI'),('CE_MFOUNDI_06','Yaoundé VI','CE_MFOUNDI'),('CE_MFOUNDI_07','Yaoundé VII','CE_MFOUNDI'),
  ('CE_NYONG_KELLE_01','Éséka','CE_NYONG_KELLE'),('CE_NYONG_KELLE_02','Bondjock','CE_NYONG_KELLE'),('CE_NYONG_KELLE_03','Biyouha','CE_NYONG_KELLE'),
  ('CE_NYONG_KELLE_04','Bot-Makak','CE_NYONG_KELLE'),('CE_NYONG_KELLE_05','Dibang','CE_NYONG_KELLE'),('CE_NYONG_KELLE_06','Makak','CE_NYONG_KELLE'),
  ('CE_NYONG_KELLE_07','Matomb','CE_NYONG_KELLE'),('CE_NYONG_KELLE_08','Messondo','CE_NYONG_KELLE'),('CE_NYONG_KELLE_09','Ngog-Mapubi','CE_NYONG_KELLE'),
  ('CE_NYONG_KELLE_10','Nguibassal','CE_NYONG_KELLE'),
  ('CE_NYONG_MFOUMOU_01','Akonolinga','CE_NYONG_MFOUMOU'),('CE_NYONG_MFOUMOU_02','Ayos','CE_NYONG_MFOUMOU'),('CE_NYONG_MFOUMOU_03','Endom','CE_NYONG_MFOUMOU'),
  ('CE_NYONG_MFOUMOU_04','Kobdombo','CE_NYONG_MFOUMOU'),('CE_NYONG_MFOUMOU_05','Mengang','CE_NYONG_MFOUMOU'),('CE_NYONG_MFOUMOU_06','Nyakokombo','CE_NYONG_MFOUMOU'),
  ('CE_NYONG_SOO_01','Mbalmayo','CE_NYONG_SOO'),('CE_NYONG_SOO_02','Akoeman','CE_NYONG_SOO'),('CE_NYONG_SOO_03','Dzeng','CE_NYONG_SOO'),
  ('CE_NYONG_SOO_04','Mengueme','CE_NYONG_SOO'),('CE_NYONG_SOO_05','Ngomedzap','CE_NYONG_SOO'),('CE_NYONG_SOO_06','Nkolmetet','CE_NYONG_SOO'),
  ('ES_BOUMBA_NGOKO_01','Yokadouma','ES_BOUMBA_NGOKO'),('ES_BOUMBA_NGOKO_02','Gari-Gombo','ES_BOUMBA_NGOKO'),
  ('ES_BOUMBA_NGOKO_03','Moloundou','ES_BOUMBA_NGOKO'),('ES_BOUMBA_NGOKO_04','Salapoumbé','ES_BOUMBA_NGOKO'),
  ('ES_HAUT_NYONG_01','Abong-Mbang','ES_HAUT_NYONG'),('ES_HAUT_NYONG_02','Atok','ES_HAUT_NYONG'),('ES_HAUT_NYONG_03','Dimako','ES_HAUT_NYONG'),
  ('ES_HAUT_NYONG_04','Doumaintang','ES_HAUT_NYONG'),('ES_HAUT_NYONG_05','Doumé','ES_HAUT_NYONG'),('ES_HAUT_NYONG_06','Lomié','ES_HAUT_NYONG'),
  ('ES_HAUT_NYONG_07','Mboma','ES_HAUT_NYONG'),('ES_HAUT_NYONG_08','Messamena','ES_HAUT_NYONG'),('ES_HAUT_NYONG_09','Messok','ES_HAUT_NYONG'),
  ('ES_HAUT_NYONG_10','Mindourou','ES_HAUT_NYONG'),('ES_HAUT_NYONG_11','Ngoyla','ES_HAUT_NYONG'),('ES_HAUT_NYONG_12','Nguelemendouka','ES_HAUT_NYONG'),
  ('ES_HAUT_NYONG_13','Somalomo','ES_HAUT_NYONG'),
  ('ES_KADEY_01','Batouri','ES_KADEY'),('ES_KADEY_02','Kentzou','ES_KADEY'),('ES_KADEY_03','Kette','ES_KADEY'),
  ('ES_KADEY_04','Mbang','ES_KADEY'),('ES_KADEY_05','Ndélélé','ES_KADEY'),('ES_KADEY_06','Ouli','ES_KADEY'),
  ('ES_LOM_DJEREM_01','Bertoua I','ES_LOM_DJEREM'),('ES_LOM_DJEREM_02','Bertoua II','ES_LOM_DJEREM'),('ES_LOM_DJEREM_03','Bélabo','ES_LOM_DJEREM'),
  ('ES_LOM_DJEREM_04','Bétaré-Oya','ES_LOM_DJEREM'),('ES_LOM_DJEREM_05','Diang','ES_LOM_DJEREM'),('ES_LOM_DJEREM_06','Garoua-Boulaï','ES_LOM_DJEREM'),
  ('ES_LOM_DJEREM_07','Mandjou','ES_LOM_DJEREM'),('ES_LOM_DJEREM_08','Ngoura','ES_LOM_DJEREM'),
  ('EN_DIAMARE_01','Maroua I','EN_DIAMARE'),('EN_DIAMARE_02','Maroua II','EN_DIAMARE'),('EN_DIAMARE_03','Maroua III','EN_DIAMARE'),
  ('EN_DIAMARE_04','Bogo','EN_DIAMARE'),('EN_DIAMARE_05','Dargala','EN_DIAMARE'),('EN_DIAMARE_06','Gazawa','EN_DIAMARE'),
  ('EN_DIAMARE_07','Meri','EN_DIAMARE'),('EN_DIAMARE_08','Ndoukoula','EN_DIAMARE'),('EN_DIAMARE_09','Pette','EN_DIAMARE'),
  ('EN_LOGONE_CHARI_01','Kousséri','EN_LOGONE_CHARI'),('EN_LOGONE_CHARI_02','Blangoua','EN_LOGONE_CHARI'),('EN_LOGONE_CHARI_03','Darak','EN_LOGONE_CHARI'),
  ('EN_LOGONE_CHARI_04','Fotokol','EN_LOGONE_CHARI'),('EN_LOGONE_CHARI_05','Goulfey','EN_LOGONE_CHARI'),('EN_LOGONE_CHARI_06','Hile-Alifa','EN_LOGONE_CHARI'),
  ('EN_LOGONE_CHARI_07','Logone-Birni','EN_LOGONE_CHARI'),('EN_LOGONE_CHARI_08','Makary','EN_LOGONE_CHARI'),('EN_LOGONE_CHARI_09','Waza','EN_LOGONE_CHARI'),
  ('EN_LOGONE_CHARI_10','Zina','EN_LOGONE_CHARI'),
  ('EN_MAYO_DANAY_01','Yagoua','EN_MAYO_DANAY'),('EN_MAYO_DANAY_02','Datchéka','EN_MAYO_DANAY'),('EN_MAYO_DANAY_03','Gobo','EN_MAYO_DANAY'),
  ('EN_MAYO_DANAY_04','Guémé','EN_MAYO_DANAY'),('EN_MAYO_DANAY_05','Guéré','EN_MAYO_DANAY'),('EN_MAYO_DANAY_06','Kai-Kai','EN_MAYO_DANAY'),
  ('EN_MAYO_DANAY_07','Kalfou','EN_MAYO_DANAY'),('EN_MAYO_DANAY_08','Kar-Hay','EN_MAYO_DANAY'),('EN_MAYO_DANAY_09','Maga','EN_MAYO_DANAY'),
  ('EN_MAYO_DANAY_10','Tchatibali','EN_MAYO_DANAY'),('EN_MAYO_DANAY_11','Wina','EN_MAYO_DANAY'),
  ('EN_MAYO_KANI_01','Kaélé','EN_MAYO_KANI'),('EN_MAYO_KANI_02','Dziguilao','EN_MAYO_KANI'),('EN_MAYO_KANI_03','Guidiguis','EN_MAYO_KANI'),
  ('EN_MAYO_KANI_04','Mindif','EN_MAYO_KANI'),('EN_MAYO_KANI_05','Moulvoudaye','EN_MAYO_KANI'),('EN_MAYO_KANI_06','Moutourwa','EN_MAYO_KANI'),
  ('EN_MAYO_KANI_07','Porhi','EN_MAYO_KANI'),('EN_MAYO_KANI_08','Taïbong','EN_MAYO_KANI'),('EN_MAYO_KANI_09','Touloum','EN_MAYO_KANI'),
  ('EN_MAYO_SAVA_01','Mora','EN_MAYO_SAVA'),('EN_MAYO_SAVA_02','Kolofata','EN_MAYO_SAVA'),('EN_MAYO_SAVA_03','Tokombéré','EN_MAYO_SAVA'),
  ('EN_MAYO_TSANAGA_01','Mokolo','EN_MAYO_TSANAGA'),('EN_MAYO_TSANAGA_02','Bourrha','EN_MAYO_TSANAGA'),('EN_MAYO_TSANAGA_03','Hina','EN_MAYO_TSANAGA'),
  ('EN_MAYO_TSANAGA_04','Koza','EN_MAYO_TSANAGA'),('EN_MAYO_TSANAGA_05','Mogodé','EN_MAYO_TSANAGA'),('EN_MAYO_TSANAGA_06','Mozogo','EN_MAYO_TSANAGA'),
  ('EN_MAYO_TSANAGA_07','Soulédé-Roua','EN_MAYO_TSANAGA'),
  ('LT_MOUNGO_01','Nkongsamba I','LT_MOUNGO'),('LT_MOUNGO_02','Nkongsamba II','LT_MOUNGO'),('LT_MOUNGO_03','Nkongsamba III','LT_MOUNGO'),
  ('LT_MOUNGO_04','Baré-Bakem','LT_MOUNGO'),('LT_MOUNGO_05','Bonaléa','LT_MOUNGO'),('LT_MOUNGO_06','Dibombari','LT_MOUNGO'),
  ('LT_MOUNGO_07','Ebone','LT_MOUNGO'),('LT_MOUNGO_08','Loum','LT_MOUNGO'),('LT_MOUNGO_09','Manjo','LT_MOUNGO'),
  ('LT_MOUNGO_10','Mbanga','LT_MOUNGO'),('LT_MOUNGO_11','Melong','LT_MOUNGO'),('LT_MOUNGO_12','Mombo','LT_MOUNGO'),
  ('LT_MOUNGO_13','Njombé-Penja','LT_MOUNGO'),('LT_MOUNGO_14','Nlonako','LT_MOUNGO'),
  ('LT_NKAM_01','Yabassi','LT_NKAM'),('LT_NKAM_02','Nkondjock','LT_NKAM'),('LT_NKAM_03','Nord-Makombé','LT_NKAM'),('LT_NKAM_04','Yingui','LT_NKAM'),
  ('LT_SANAGA_MARITIME_01','Édéa I','LT_SANAGA_MARITIME'),('LT_SANAGA_MARITIME_02','Édéa II','LT_SANAGA_MARITIME'),('LT_SANAGA_MARITIME_03','Dibamba','LT_SANAGA_MARITIME'),
  ('LT_SANAGA_MARITIME_04','Dizangué','LT_SANAGA_MARITIME'),('LT_SANAGA_MARITIME_05','Massock-Songloulou','LT_SANAGA_MARITIME'),('LT_SANAGA_MARITIME_06','Mouanko','LT_SANAGA_MARITIME'),
  ('LT_SANAGA_MARITIME_07','Ndom','LT_SANAGA_MARITIME'),('LT_SANAGA_MARITIME_08','Ngambé','LT_SANAGA_MARITIME'),('LT_SANAGA_MARITIME_09','Ngwei','LT_SANAGA_MARITIME'),
  ('LT_SANAGA_MARITIME_10','Nyanon','LT_SANAGA_MARITIME'),('LT_SANAGA_MARITIME_11','Pouma','LT_SANAGA_MARITIME'),
  ('LT_WOURI_01','Douala I','LT_WOURI'),('LT_WOURI_02','Douala II','LT_WOURI'),('LT_WOURI_03','Douala III','LT_WOURI'),
  ('LT_WOURI_04','Douala IV','LT_WOURI'),('LT_WOURI_05','Douala V','LT_WOURI'),('LT_WOURI_06','Douala VI','LT_WOURI'),('LT_WOURI_07','Manoka','LT_WOURI'),
  ('NO_BENOUE_01','Garoua I','NO_BENOUE'),('NO_BENOUE_02','Garoua II','NO_BENOUE'),('NO_BENOUE_03','Garoua III','NO_BENOUE'),
  ('NO_BENOUE_04','Bascheo','NO_BENOUE'),('NO_BENOUE_05','Bibemi','NO_BENOUE'),('NO_BENOUE_06','Dembo','NO_BENOUE'),
  ('NO_BENOUE_07','Lagdo','NO_BENOUE'),('NO_BENOUE_08','Mayo-Hourna','NO_BENOUE'),('NO_BENOUE_09','Ngong','NO_BENOUE'),
  ('NO_BENOUE_10','Pitoa','NO_BENOUE'),('NO_BENOUE_11','Tcheboa','NO_BENOUE'),('NO_BENOUE_12','Touroua','NO_BENOUE'),
  ('NO_FARO_01','Poli','NO_FARO'),('NO_FARO_02','Beka','NO_FARO'),
  ('NO_MAYO_LOUTI_01','Guider','NO_MAYO_LOUTI'),('NO_MAYO_LOUTI_02','Figuil','NO_MAYO_LOUTI'),('NO_MAYO_LOUTI_03','Mayo-Oulo','NO_MAYO_LOUTI'),
  ('NO_MAYO_REY_01','Tcholliré','NO_MAYO_REY'),('NO_MAYO_REY_02','Madingring','NO_MAYO_REY'),('NO_MAYO_REY_03','Rey-Bouba','NO_MAYO_REY'),
  ('NO_MAYO_REY_04','Tchollire','NO_MAYO_REY'),('NO_MAYO_REY_05','Touboro','NO_MAYO_REY'),
  ('NW_BOYO_01','Fundong','NW_BOYO'),('NW_BOYO_02','Belo','NW_BOYO'),('NW_BOYO_03','Bum','NW_BOYO'),('NW_BOYO_04','Njinikom','NW_BOYO'),
  ('NW_BUI_01','Kumbo','NW_BUI'),('NW_BUI_02','Jakiri','NW_BUI'),('NW_BUI_03','Mbven','NW_BUI'),
  ('NW_BUI_04','Nkum','NW_BUI'),('NW_BUI_05','Noni','NW_BUI'),('NW_BUI_06','Oku','NW_BUI'),
  ('NW_DONGA_MANTUNG_01','Nkambé','NW_DONGA_MANTUNG'),('NW_DONGA_MANTUNG_02','Ako','NW_DONGA_MANTUNG'),('NW_DONGA_MANTUNG_03','Misaje','NW_DONGA_MANTUNG'),
  ('NW_DONGA_MANTUNG_04','Ndu','NW_DONGA_MANTUNG'),('NW_DONGA_MANTUNG_05','Nwa','NW_DONGA_MANTUNG'),
  ('NW_MENCHUM_01','Wum','NW_MENCHUM'),('NW_MENCHUM_02','Benakuma','NW_MENCHUM'),('NW_MENCHUM_03','Fungom','NW_MENCHUM'),('NW_MENCHUM_04','Furu-Awa','NW_MENCHUM'),
  ('NW_MEZAM_01','Bamenda I','NW_MEZAM'),('NW_MEZAM_02','Bamenda II','NW_MEZAM'),('NW_MEZAM_03','Bamenda III','NW_MEZAM'),
  ('NW_MEZAM_04','Bafut','NW_MEZAM'),('NW_MEZAM_05','Bali','NW_MEZAM'),('NW_MEZAM_06','Santa','NW_MEZAM'),('NW_MEZAM_07','Tubah','NW_MEZAM'),
  ('NW_MOMO_01','Mbengwi','NW_MOMO'),('NW_MOMO_02','Andek','NW_MOMO'),('NW_MOMO_03','Batibo','NW_MOMO'),
  ('NW_MOMO_04','Njikwa','NW_MOMO'),('NW_MOMO_05','Widikum-Boffe','NW_MOMO'),
  ('NW_NGOKETUNJIA_01','Ndop','NW_NGOKETUNJIA'),('NW_NGOKETUNJIA_02','Babessi','NW_NGOKETUNJIA'),('NW_NGOKETUNJIA_03','Balikumbat','NW_NGOKETUNJIA'),
  ('OU_BAMBOUTOS_01','Mbouda','OU_BAMBOUTOS'),('OU_BAMBOUTOS_02','Babadjou','OU_BAMBOUTOS'),('OU_BAMBOUTOS_03','Batcham','OU_BAMBOUTOS'),('OU_BAMBOUTOS_04','Galim','OU_BAMBOUTOS'),
  ('OU_HAUT_NKAM_01','Bafang','OU_HAUT_NKAM'),('OU_HAUT_NKAM_02','Bakou','OU_HAUT_NKAM'),('OU_HAUT_NKAM_03','Bana','OU_HAUT_NKAM'),
  ('OU_HAUT_NKAM_04','Bandja','OU_HAUT_NKAM'),('OU_HAUT_NKAM_05','Banka','OU_HAUT_NKAM'),('OU_HAUT_NKAM_06','Banwa','OU_HAUT_NKAM'),('OU_HAUT_NKAM_07','Kékem','OU_HAUT_NKAM'),
  ('OU_HAUTS_PLATEAUX_01','Baham','OU_HAUTS_PLATEAUX'),('OU_HAUTS_PLATEAUX_02','Bamendjou','OU_HAUTS_PLATEAUX'),('OU_HAUTS_PLATEAUX_03','Bangou','OU_HAUTS_PLATEAUX'),('OU_HAUTS_PLATEAUX_04','Batié','OU_HAUTS_PLATEAUX'),
  ('OU_KOUNG_KHI_01','Bandjoun','OU_KOUNG_KHI'),('OU_KOUNG_KHI_02','Bayangam','OU_KOUNG_KHI'),('OU_KOUNG_KHI_03','Demdeng','OU_KOUNG_KHI'),
  ('OU_MENOUA_01','Dschang','OU_MENOUA'),('OU_MENOUA_02','Fokoué','OU_MENOUA'),('OU_MENOUA_03','Fongo-Tongo','OU_MENOUA'),
  ('OU_MENOUA_04','Nkong-Ni','OU_MENOUA'),('OU_MENOUA_05','Penka-Michel','OU_MENOUA'),('OU_MENOUA_06','Santchou','OU_MENOUA'),
  ('OU_MIFI_01','Bafoussam I','OU_MIFI'),('OU_MIFI_02','Bafoussam II','OU_MIFI'),('OU_MIFI_03','Bafoussam III','OU_MIFI'),
  ('OU_NDE_01','Bangangté','OU_NDE'),('OU_NDE_02','Bassamba','OU_NDE'),('OU_NDE_03','Bazou','OU_NDE'),('OU_NDE_04','Tonga','OU_NDE'),
  ('OU_NOUN_01','Foumban','OU_NOUN'),('OU_NOUN_02','Bangourain','OU_NOUN'),('OU_NOUN_03','Foumbot','OU_NOUN'),
  ('OU_NOUN_04','Kouoptamo','OU_NOUN'),('OU_NOUN_05','Koutaba','OU_NOUN'),('OU_NOUN_06','Magba','OU_NOUN'),
  ('OU_NOUN_07','Malantouen','OU_NOUN'),('OU_NOUN_08','Massangam','OU_NOUN'),('OU_NOUN_09','Njimom','OU_NOUN'),
  ('SU_DJA_LOBO_01','Sangmélima','SU_DJA_LOBO'),('SU_DJA_LOBO_02','Bengbis','SU_DJA_LOBO'),('SU_DJA_LOBO_03','Djoum','SU_DJA_LOBO'),
  ('SU_DJA_LOBO_04','Meyomessala','SU_DJA_LOBO'),('SU_DJA_LOBO_05','Meyomessi','SU_DJA_LOBO'),('SU_DJA_LOBO_06','Mintom','SU_DJA_LOBO'),
  ('SU_DJA_LOBO_07','Oveng','SU_DJA_LOBO'),('SU_DJA_LOBO_08','Zoétélé','SU_DJA_LOBO'),
  ('SU_MVILA_01','Ebolowa I','SU_MVILA'),('SU_MVILA_02','Ebolowa II','SU_MVILA'),('SU_MVILA_03','Biwong-Bane','SU_MVILA'),
  ('SU_MVILA_04','Biwong-Bulu','SU_MVILA'),('SU_MVILA_05','Efoulan','SU_MVILA'),('SU_MVILA_06','Mengong','SU_MVILA'),
  ('SU_MVILA_07','Mvangan','SU_MVILA'),('SU_MVILA_08','Ngoulemakong','SU_MVILA'),
  ('SU_OCEAN_01','Kribi I','SU_OCEAN'),('SU_OCEAN_02','Kribi II','SU_OCEAN'),('SU_OCEAN_03','Akom II','SU_OCEAN'),
  ('SU_OCEAN_04','Bipindi','SU_OCEAN'),('SU_OCEAN_05','Campo','SU_OCEAN'),('SU_OCEAN_06','Lokoundjé','SU_OCEAN'),
  ('SU_OCEAN_07','Lolodorf','SU_OCEAN'),('SU_OCEAN_08','Mvengué','SU_OCEAN'),('SU_OCEAN_09','Niete','SU_OCEAN'),
  ('SU_VALLEE_NTEM_01','Ambam','SU_VALLEE_NTEM'),('SU_VALLEE_NTEM_02','Kyé-Ossi','SU_VALLEE_NTEM'),('SU_VALLEE_NTEM_03','Ma''an','SU_VALLEE_NTEM'),('SU_VALLEE_NTEM_04','Olamze','SU_VALLEE_NTEM'),
  ('SW_FAKO_01','Limbé I','SW_FAKO'),('SW_FAKO_02','Limbé II','SW_FAKO'),('SW_FAKO_03','Limbé III','SW_FAKO'),
  ('SW_FAKO_04','Buea','SW_FAKO'),('SW_FAKO_05','Idenau','SW_FAKO'),('SW_FAKO_06','Muyuka','SW_FAKO'),
  ('SW_FAKO_07','Tiko','SW_FAKO'),('SW_FAKO_08','West Coast','SW_FAKO'),
  ('SW_KOUPE_MANENGOUBA_01','Bangem','SW_KOUPE_MANENGOUBA'),('SW_KOUPE_MANENGOUBA_02','Nguti','SW_KOUPE_MANENGOUBA'),('SW_KOUPE_MANENGOUBA_03','Tombel','SW_KOUPE_MANENGOUBA'),
  ('SW_LEBIALEM_01','Menji','SW_LEBIALEM'),('SW_LEBIALEM_02','Alou','SW_LEBIALEM'),('SW_LEBIALEM_03','Fontem','SW_LEBIALEM'),('SW_LEBIALEM_04','Wabane','SW_LEBIALEM'),
  ('SW_MANYU_01','Mamfé','SW_MANYU'),('SW_MANYU_02','Akwaya','SW_MANYU'),('SW_MANYU_03','Eyumojock','SW_MANYU'),('SW_MANYU_04','Tinto','SW_MANYU'),
  ('SW_MEME_01','Kumba I','SW_MEME'),('SW_MEME_02','Kumba II','SW_MEME'),('SW_MEME_03','Kumba III','SW_MEME'),
  ('SW_MEME_04','Konye','SW_MEME'),('SW_MEME_05','Mbonge','SW_MEME'),('SW_MEME_06','Ekondo-Titi','SW_MEME'),
  ('SW_NDIAN_01','Mundemba','SW_NDIAN'),('SW_NDIAN_02','Bamusso','SW_NDIAN'),('SW_NDIAN_03','Dikome-Balue','SW_NDIAN'),
  ('SW_NDIAN_04','Ekondo-Titi','SW_NDIAN'),('SW_NDIAN_05','Idabato','SW_NDIAN'),('SW_NDIAN_06','Isanguele','SW_NDIAN'),
  ('SW_NDIAN_07','Kombo-Abedimo','SW_NDIAN'),('SW_NDIAN_08','Kombo-Itindi','SW_NDIAN')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.product_catalog(slug,name_fr,name_en,name_local,category,unit_default,season_start_month,season_end_month) VALUES
  ('cacao','Cacao','Cocoa','Kakao','cultures_rente','kg',9,2),
  ('cafe-arabica','Café Arabica','Arabica Coffee','Café','cultures_rente','kg',10,1),
  ('cafe-robusta','Café Robusta','Robusta Coffee','Café','cultures_rente','kg',11,3),
  ('coton','Coton','Cotton','Kadu','cultures_rente','kg',10,1),
  ('huile-palme','Huile de palme','Palm Oil','Mbanga','cultures_rente','L',1,12),
  ('caoutchouc','Caoutchouc','Rubber',NULL,'cultures_rente','kg',1,12),
  ('mais','Maïs','Maize','Ngon','cereales','kg',7,10),
  ('riz','Riz paddy','Rice','Rendé','cereales','kg',9,12),
  ('mil','Mil','Millet','Muskuari','cereales','kg',10,12),
  ('sorgho','Sorgho','Sorghum','Muskuwaari','cereales','kg',10,12),
  ('ble','Blé','Wheat',NULL,'cereales','kg',11,2),
  ('manioc','Manioc','Cassava','Mbong','tubercules','kg',1,12),
  ('igname','Igname','Yam','Ekwang','tubercules','kg',8,12),
  ('patate-douce','Patate douce','Sweet Potato',NULL,'tubercules','kg',1,12),
  ('pomme-terre','Pomme de terre','Potato',NULL,'tubercules','kg',10,2),
  ('macabo','Macabo','Cocoyam','Ntele','tubercules','kg',1,12),
  ('taro','Taro','Taro',NULL,'tubercules','kg',1,12),
  ('plantain','Plantain','Plantain','Kondre','fruits','kg',1,12),
  ('banane-douce','Banane douce','Banana',NULL,'fruits','kg',1,12),
  ('ananas','Ananas','Pineapple',NULL,'fruits','kg',5,9),
  ('mangue','Mangue','Mango',NULL,'fruits','kg',3,6),
  ('papaye','Papaye','Papaya',NULL,'fruits','kg',1,12),
  ('avocat','Avocat','Avocado',NULL,'fruits','kg',5,9),
  ('orange','Orange','Orange',NULL,'fruits','kg',11,3),
  ('citron','Citron','Lemon',NULL,'fruits','kg',1,12),
  ('safou','Safou','African Plum','Sah','fruits','kg',6,10),
  ('tomate','Tomate','Tomato',NULL,'legumes','kg',1,12),
  ('oignon','Oignon','Onion',NULL,'legumes','kg',10,3),
  ('piment','Piment','Chili','Ndanga','legumes','kg',1,12),
  ('poivron','Poivron','Bell Pepper',NULL,'legumes','kg',1,12),
  ('carotte','Carotte','Carrot',NULL,'legumes','kg',10,3),
  ('gombo','Gombo','Okra',NULL,'legumes','kg',4,10),
  ('folong','Folong','African Spinach','Folon','legumes','botte',1,12),
  ('ndole','Ndolé','Bitter Leaf',NULL,'legumes','botte',1,12),
  ('haricot','Haricot','Beans',NULL,'legumineuses','kg',6,10),
  ('arachide','Arachide','Groundnut','Owondo','legumineuses','kg',7,11),
  ('soja','Soja','Soybean',NULL,'legumineuses','kg',7,11),
  ('niebe','Niébé','Cowpea',NULL,'legumineuses','kg',8,11),
  ('poulet','Poulet fermier','Free-range Chicken',NULL,'elevage','pièce',1,12),
  ('oeufs','Œufs','Eggs',NULL,'elevage','plateau',1,12),
  ('miel','Miel','Honey',NULL,'transformes','L',1,12),
  ('poisson-fume','Poisson fumé','Smoked Fish',NULL,'peche','kg',1,12)
ON CONFLICT (slug) DO NOTHING;

DROP TRIGGER IF EXISTS trg_product_catalog_updated ON public.product_catalog;
CREATE TRIGGER trg_product_catalog_updated
  BEFORE UPDATE ON public.product_catalog
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
