import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiChatCompletion } from "@/lib/ai.server";
import { userHasRole } from "@/lib/role-check";

export const NEWS_SOURCES = {
  climate_alerts: "Alertes climat (ONACC)",
  market_prices: "Prix du marché",
  jobs: "Offres d'emploi",
  training_modules: "Formations",
  equipment: "Équipements",
  cooperatives: "Coopératives",
  b2b_events: "Agenda B2B",
} as const;
export type NewsSource = keyof typeof NEWS_SOURCES;

const input = z.object({
  source: z.enum(Object.keys(NEWS_SOURCES) as [NewsSource, ...NewsSource[]]),
  category: z.enum(["news", "blog", "bulletin"]),
  instructions: z.string().max(1000).optional(),
});

export type NewsDraft = { title: string; excerpt: string; body: string; source_ref: string; provider: string };

/** Génère un brouillon d'article à partir des données réelles de la plateforme (admin uniquement). */
export const generateNewsDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data, context }): Promise<NewsDraft> => {
    const { supabase, userId } = context as { supabase: any; userId: string };
    if (!(await userHasRole(supabase, userId, "admin"))) throw new Error("Accès réservé aux administrateurs");

    const { data: rows, error } = await supabase.from(data.source).select("*").order("created_at", { ascending: false }).limit(12);
    if (error) throw new Error("Lecture des données impossible");
    if (!rows?.length) throw new Error("Aucune donnée disponible pour cette source");
    const strip = (r: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== null && !/(_id$|^id$|phone|email|user|created_by|owner|photo|image|url)/i.test(k) && String(v).length < 800));
    const facts = JSON.stringify(rows.map(strip)).slice(0, 12000);

    const kind = data.category === "blog" ? "un article de blog pédagogique (600-900 mots)" : data.category === "bulletin" ? "un bulletin d'information synthétique avec des points clés" : "une actualité courte (250-400 mots)";
    const prompt = `Tu es rédacteur pour AgroConnect, plateforme agricole du Cameroun et de la CEMAC. Rédige en français ${kind} à partir UNIQUEMENT des données ci-dessous (source : ${NEWS_SOURCES[data.source]}). N'invente aucun chiffre, nom, lieu ou date absent des données. Utilise du Markdown simple (## titres, listes). Termine par un appel à l'action vers agroconnectcm.com.
${data.instructions ? `Consignes de l'administrateur : ${data.instructions}\n` : ""}
Données : ${facts}

Réponds UNIQUEMENT en JSON : {"title":"","excerpt":"résumé de 1-2 phrases","body":"markdown"}`;

    const { json, provider } = await aiChatCompletion({ messages: [{ role: "user", content: prompt }], response_format: { type: "json_object" } });
    const raw = json.choices?.[0]?.message?.content ?? "{}";
    let p: any = {};
    try { p = JSON.parse(String(raw).replace(/^```(json)?|```$/g, "").trim()); } catch { p = { body: String(raw) }; }
    const body = String(p.body ?? "").trim();
    if (!body) throw new Error("L'IA n'a pas produit de texte, réessayez");
    return { title: String(p.title ?? "Actualité AgroConnect").slice(0, 160), excerpt: String(p.excerpt ?? "").slice(0, 400), body, source_ref: `${data.source}:${rows.length}`, provider };
  });
