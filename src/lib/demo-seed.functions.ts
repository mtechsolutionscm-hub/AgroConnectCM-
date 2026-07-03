import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase
    .from("user_roles").select("user_id")
    .eq("user_id", userId).eq("role", "admin").maybeSingle();
  if (!data) throw new Error("Réservé aux administrateurs");
}

const COOPS = [
  { name: "COOPAGRI Adamaoua", region: "Adamaoua", department: "Vina", commune: "Ngaoundéré", contact_phone: "677 111 222", filieres: ["Maïs", "Soja"] },
  { name: "COOP-CAFÉ Ouest",   region: "Ouest",    department: "Mifi",              commune: "Bafoussam", contact_phone: "677 222 333", filieres: ["Café"] },
  { name: "COOP-CACAO Centre", region: "Centre",   department: "Nyong-et-Kellé",    commune: "Eséka",     contact_phone: "677 333 444", filieres: ["Cacao"] },
  { name: "COOP-RIZ Nord",     region: "Nord",     department: "Bénoué",            commune: "Garoua",    contact_phone: "677 444 555", filieres: ["Riz"] },
  { name: "COOP-MANIOC Littoral", region: "Littoral", department: "Wouri",          commune: "Douala",    contact_phone: "677 555 666", filieres: ["Manioc"] },
];

const PRICES = [
  { product: "Maïs",      unit: "kg",     price_fcfa: 350,  region: "Adamaoua" },
  { product: "Soja",      unit: "kg",     price_fcfa: 600,  region: "Adamaoua" },
  { product: "Riz paddy", unit: "kg",     price_fcfa: 450,  region: "Nord" },
  { product: "Manioc",    unit: "kg",     price_fcfa: 250,  region: "Littoral" },
  { product: "Plantain",  unit: "régime", price_fcfa: 4000, region: "Centre" },
  { product: "Oignons",   unit: "kg",     price_fcfa: 700,  region: "Extrême-Nord" },
  { product: "Tomates",   unit: "kg",     price_fcfa: 800,  region: "Ouest" },
  { product: "Cacao",     unit: "kg",     price_fcfa: 2000, region: "Centre" },
  { product: "Café",      unit: "kg",     price_fcfa: 2300, region: "Ouest" },
];

const TRAININGS = [
  { title: "Agriculture intelligente face au climat", duration_min: 960, description: "Techniques agricoles adaptées aux changements climatiques.", category: "climat" },
  { title: "Marketing agricole",                       duration_min: 480, description: "Commercialiser efficacement sa production.",                 category: "marketing" },
  { title: "Agriculture biologique",                   duration_min: 1440, description: "Production sans pesticides chimiques.",                    category: "agroecologie" },
  { title: "Utilisation d'AgroConnect",                duration_min: 120, description: "Formation pratique sur la plateforme.",                     category: "outils" },
  { title: "Gestion d'une coopérative",                duration_min: 960, description: "Organisation et gouvernance coopérative.",                  category: "gestion" },
];

const ALERTS: Array<{ region: string; title: string; message: string; severity: "info" | "warning" | "critical" }> = [
  { region: "Adamaoua",      title: "Fortes pluies", message: "Fortes pluies attendues cette semaine.",         severity: "warning" },
  { region: "Nord",          title: "Forte chaleur", message: "Risque de forte chaleur, protéger les cultures.", severity: "warning" },
  { region: "Extrême-Nord",  title: "Vents violents",message: "Vents violents annoncés cette semaine.",         severity: "critical" },
  { region: "National",      title: "Saison sèche",  message: "Début de la saison sèche dans certaines localités.", severity: "info" },
  { region: "Adamaoua",      title: "Semis Maïs",    message: "Période favorable aux semis de maïs.",           severity: "info" },
];

const JOBS = [
  { title: "Agent de collecte agricole",  location: "Ngaoundéré", category: "logistique", description: "Collecte et regroupement de produits agricoles." },
  { title: "Technicien agricole",         location: "Garoua",     category: "agriculture", description: "Appui technique aux producteurs." },
  { title: "Chauffeur-livreur agricole",  location: "Douala",     category: "logistique", description: "Livraison de produits agricoles." },
  { title: "Animateur de coopérative",    location: "Bafoussam",  category: "coop",        description: "Animation et suivi d'une coopérative." },
  { title: "Commercial produits agricoles", location: "Yaoundé",  category: "commerce",   description: "Vente B2B de produits agricoles." },
];

const AGENCIES = [
  { name: "Express Agro",     vehicle_type: "Moto",       capacity_kg: 100,   region: "Adamaoua", zone: "Ngaoundéré", base_fee_fcfa: 2000,  availability: "Disponible", fare_label: "2 000 FCFA" },
  { name: "Green Transport",  vehicle_type: "Tricycle",   capacity_kg: 500,   region: "Nord",     zone: "Garoua",     base_fee_fcfa: 5000,  availability: "Disponible", fare_label: "5 000 FCFA" },
  { name: "Rapid Cargo",      vehicle_type: "Pick-up",    capacity_kg: 2000,  region: "Centre",   zone: "Yaoundé",    base_fee_fcfa: 15000, availability: "Disponible", fare_label: "15 000 FCFA" },
  { name: "Agro Logistics",   vehicle_type: "Camion",     capacity_kg: 10000, region: "National", zone: "National",   base_fee_fcfa: 25000, availability: "Disponible", fare_label: "Sur devis" },
  { name: "Mbolo Livraison",  vehicle_type: "Camionnette",capacity_kg: 3000,  region: "Littoral", zone: "Douala",     base_fee_fcfa: 10000, availability: "Disponible", fare_label: "10 000 FCFA" },
];

// Real produce photos from Unsplash (public CDN). Each listing ships with
// 8 real photos so seeded demo data comfortably clears the 5–10 photo rule
// enforced by the DB trigger, and no placeholder icons or emoji stand-ins
// ever end up in the marketplace.
const UNSPLASH = (id: string) => `https://images.unsplash.com/${id}?w=1200&auto=format&fit=crop&q=80`;

const IMGS = {
  mais: [
    UNSPLASH("photo-1601593768799-76ce7d5eaadf"), // corn cobs
    UNSPLASH("photo-1551754655-cd27e38d2076"),    // corn field
    UNSPLASH("photo-1596273312170-83a3a3d3a05e"), // shelled corn
    UNSPLASH("photo-1518977676601-b53f82aba655"), // yellow corn
    UNSPLASH("photo-1500595046743-cd271d694d30"), // corn kernels
    UNSPLASH("photo-1601472544620-b06636a9ac91"), // corn stacks
    UNSPLASH("photo-1574323347407-f5e1c5a1ec21"), // corn market
    UNSPLASH("photo-1622542796254-5b9c46ab0d2f"), // corn harvest bags
  ],
  soja: [
    UNSPLASH("photo-1620812097822-e5c98e9d90dc"), // soybeans in hand
    UNSPLASH("photo-1601058272261-6c8f9e778a91"), // soybean pods
    UNSPLASH("photo-1594282486552-05b4d80fbb9f"), // soy sack
    UNSPLASH("photo-1584967918708-2701e56d1c15"), // soybean field
    UNSPLASH("photo-1585155770447-2f66e2a397b5"), // soybeans bowl
    UNSPLASH("photo-1615485290382-441e4d049cb5"), // beans texture
    UNSPLASH("photo-1610725664285-7c57e6eeac3f"), // legume mix
    UNSPLASH("photo-1509440159596-0249088772ff"), // grain closeup
  ],
  riz: [
    UNSPLASH("photo-1586201375761-83865001e31c"), // rice bowl
    UNSPLASH("photo-1550459389-1b9d8ec1c0d6"),    // rice sacks
    UNSPLASH("photo-1568347355280-d33fdf77d42a"), // paddy field
    UNSPLASH("photo-1594736797933-d0201ba2fe65"), // rice harvest
    UNSPLASH("photo-1536304993881-ff6e9eefa2a6"), // rice grains
    UNSPLASH("photo-1594489573221-cf1c5ac6df22"), // rice terraces
    UNSPLASH("photo-1626016570789-e29d150fd48b"), // rice scoop
    UNSPLASH("photo-1626197031507-c17099753214"), // paddy farmer
  ],
  manioc: [
    UNSPLASH("photo-1596040033229-a9821ebd058d"), // cassava roots
    UNSPLASH("photo-1615485500704-8e990f9900f7"), // cassava peeled
    UNSPLASH("photo-1610348725531-843dff563e2c"), // tuber market
    UNSPLASH("photo-1568702846914-96b305d2aaeb"), // root vegetables
    UNSPLASH("photo-1518843875459-f738682238a6"), // fresh roots
    UNSPLASH("photo-1573246123716-6b1782bfc499"), // yam & cassava
    UNSPLASH("photo-1615486511484-92e172cc4fe0"), // peeled tubers
    UNSPLASH("photo-1596591868231-05e908752cc9"), // farm harvest
  ],
  tomates: [
    UNSPLASH("photo-1592924357228-91a4daadcfea"), // red tomatoes cluster
    UNSPLASH("photo-1546470427-e26264be0b0d"),    // fresh tomato basket
    UNSPLASH("photo-1524593166156-312f362cada0"), // tomato harvest
    UNSPLASH("photo-1607305387299-a3d9611cd469"), // tomato varieties
    UNSPLASH("photo-1582284540020-8acbe03f4924"), // tomato closeup
    UNSPLASH("photo-1561136594-7f68413baa99"),    // tomatoes crate
    UNSPLASH("photo-1587049352846-4a222e784d38"), // vine tomatoes
    UNSPLASH("photo-1592841200221-a6898f307baa"), // heirloom tomatoes
  ],
  plantain: [
    UNSPLASH("photo-1543218024-57a70143c369"),    // plantain bunch
    UNSPLASH("photo-1603833665858-e61d17a86224"), // ripe plantains
    UNSPLASH("photo-1571771894821-ce9b6c11b08e"), // plantain tree
    UNSPLASH("photo-1528825871115-3581a5387919"), // banana closeup
    UNSPLASH("photo-1587132137056-bfbf0166836e"), // plantain market
    UNSPLASH("photo-1574226516831-e1dff420e12e"), // green plantains
    UNSPLASH("photo-1601493700631-2b16ec4b4716"), // banana stalk
    UNSPLASH("photo-1610970881699-44a5587cabec"), // plantain hands
  ],
  cacao: [
    UNSPLASH("photo-1606312619070-d48b4c652a52"), // cacao pods
    UNSPLASH("photo-1519162808019-7de1683fa2ad"), // cacao beans
    UNSPLASH("photo-1590080875515-8a3a8dc5735e"), // cocoa drying
    UNSPLASH("photo-1614088685112-0a760b71a3c8"), // cacao fruit
    UNSPLASH("photo-1587049352846-4a222e784d38"), // beans macro
    UNSPLASH("photo-1548907040-4baa42d10919"),    // cocoa powder
    UNSPLASH("photo-1481391319762-47dff72954d9"), // cocoa harvest
    UNSPLASH("photo-1526484200999-19b0e93b3ea8"), // cacao tree
  ],
  arachide: [
    UNSPLASH("photo-1567569357338-eee620dfea9b"), // peanuts in shell
    UNSPLASH("photo-1568909218272-8f0d1c47d0a2"), // roasted peanuts
    UNSPLASH("photo-1590080875515-8a3a8dc5735e"), // groundnut sacks
    UNSPLASH("photo-1502389472299-cbf026317c02"), // peanuts bowl
    UNSPLASH("photo-1571506165871-ee72a35bc9d4"), // farmer with nuts
    UNSPLASH("photo-1601000938259-9e92002320b2"), // shelled peanuts
    UNSPLASH("photo-1596591868231-05e908752cc9"), // harvest heap
    UNSPLASH("photo-1615485500834-bc10199bc727"), // nut market
  ],
};

const LISTINGS = [
  { title: "Maïs (3 tonnes)",   category: "cereales",  unit: "kg", price_cfa: 350, stock: 3000, region: "Ngaoundéré", description: "Maïs local, sac de 100 kg disponible.", image_urls: IMGS.mais },
  { title: "Soja (2 tonnes)",   category: "cereales",  unit: "kg", price_cfa: 600, stock: 2000, region: "Tibati",     description: "Soja de qualité, région Adamaoua.", image_urls: IMGS.soja },
  { title: "Riz paddy (5 tonnes)", category: "cereales", unit: "kg", price_cfa: 450, stock: 5000, region: "Garoua",   description: "Riz paddy de la vallée de la Bénoué.", image_urls: IMGS.riz },
  { title: "Manioc frais (4 tonnes)", category: "tubercules", unit: "kg", price_cfa: 250, stock: 4000, region: "Douala", description: "Manioc frais du Littoral.", image_urls: IMGS.manioc },
  { title: "Tomates fraîches (1 tonne)", category: "legumes", unit: "kg", price_cfa: 800, stock: 1000, region: "Bafoussam", description: "Tomates fraîches de l'Ouest.", image_urls: IMGS.tomates },
  { title: "Plantain mûr (2 tonnes)", category: "tubercules", unit: "kg", price_cfa: 400, stock: 2000, region: "Kumba", description: "Plantain mûr du Sud-Ouest, prêt pour vente et transformation.", image_urls: IMGS.plantain },
  { title: "Cacao fermenté (1 tonne)", category: "rente", unit: "kg", price_cfa: 1500, stock: 1000, region: "Ayos", description: "Cacao fermenté et séché, qualité export.", image_urls: IMGS.cacao },
  { title: "Arachide décortiquée (1.5 tonne)", category: "cereales", unit: "kg", price_cfa: 900, stock: 1500, region: "Maroua", description: "Arachide décortiquée du Grand Nord, prête à l'emploi.", image_urls: IMGS.arachide },
];


export const seedDemoData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const uid = context.userId;
    const summary: Record<string, number> = {};

    // Cooperatives — upsert by name
    for (const c of COOPS) {
      const { data: existing } = await supabaseAdmin.from("cooperatives").select("id").eq("name", c.name).maybeSingle();
      if (existing) {
        await supabaseAdmin.from("cooperatives").update(c).eq("id", existing.id);
      } else {
        await supabaseAdmin.from("cooperatives").insert({ ...c, owner_id: uid, country: "Cameroun" });
      }
    }
    summary.cooperatives = COOPS.length;

    // Market prices — replace demo rows by re-inserting (idempotent by product+region)
    for (const p of PRICES) {
      const { data: existing } = await supabaseAdmin.from("market_prices")
        .select("id").eq("product", p.product).eq("region", p.region).maybeSingle();
      if (existing) {
        await supabaseAdmin.from("market_prices").update({ ...p, source: "AgroConnect (démo)", recorded_at: new Date().toISOString() }).eq("id", existing.id);
      } else {
        await supabaseAdmin.from("market_prices").insert({ ...p, source: "AgroConnect (démo)", created_by: uid });
      }
    }
    summary.market_prices = PRICES.length;

    // Trainings
    for (const t of TRAININGS) {
      const { data: existing } = await supabaseAdmin.from("training_modules").select("id").eq("title", t.title).maybeSingle();
      if (existing) {
        await supabaseAdmin.from("training_modules").update({ description: t.description, duration_min: t.duration_min, category: t.category, is_published: true }).eq("id", existing.id);
      } else {
        await supabaseAdmin.from("training_modules").insert({ ...t, author_id: uid, is_published: true });
      }
    }
    summary.trainings = TRAININGS.length;

    // Alerts
    for (const a of ALERTS) {
      const { data: existing } = await supabaseAdmin.from("climate_alerts").select("id").eq("title", a.title).eq("region", a.region).maybeSingle();
      if (existing) {
        await supabaseAdmin.from("climate_alerts").update({ message: a.message, severity: a.severity }).eq("id", existing.id);
      } else {
        await supabaseAdmin.from("climate_alerts").insert({ ...a, created_by: uid });
      }
    }
    summary.alerts = ALERTS.length;

    // Jobs
    for (const j of JOBS) {
      const { data: existing } = await supabaseAdmin.from("jobs").select("id").eq("title", j.title).maybeSingle();
      if (existing) {
        await supabaseAdmin.from("jobs").update({ description: j.description, location: j.location, category: j.category, status: "open" }).eq("id", existing.id);
      } else {
        await supabaseAdmin.from("jobs").insert({ ...j, poster_id: uid, status: "open" });
      }
    }
    summary.jobs = JOBS.length;

    // Delivery agencies
    for (const a of AGENCIES) {
      const { data: existing } = await supabaseAdmin.from("delivery_agencies").select("id").eq("name", a.name).maybeSingle();
      const payload = { ...a, approval_status: "approved" as const, is_active: true, reviewed_at: new Date().toISOString(), reviewed_by: uid };
      if (existing) {
        await supabaseAdmin.from("delivery_agencies").update(payload).eq("id", existing.id);
      } else {
        await supabaseAdmin.from("delivery_agencies").insert({ ...payload, owner_id: uid });
      }
    }
    summary.delivery_agencies = AGENCIES.length;

    // Listings — assign to first coop where product matches
    const { data: coopRows } = await supabaseAdmin.from("cooperatives").select("id, name, filieres");
    for (const l of LISTINGS) {
      const coop = (coopRows ?? []).find((c: any) =>
        (c.filieres ?? []).some((f: string) => l.title.toLowerCase().includes(f.toLowerCase())),
      );
      const { data: existing } = await supabaseAdmin.from("listings").select("id").eq("title", l.title).maybeSingle();
      const payload = { ...l, seller_id: uid, cooperative_id: coop?.id ?? null, is_active: true };
      if (existing) {
        await supabaseAdmin.from("listings").update(payload).eq("id", existing.id);
      } else {
        await supabaseAdmin.from("listings").insert(payload);
      }
    }
    summary.listings = LISTINGS.length;

    return { ok: true, summary };
  });
