import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type ParsedJob = {
  title: string;
  description: string;
  category: string;
  location: string;
  salary_cfa: number | null;
};

export type ParsedTraining = {
  title: string;
  description: string;
  category: string;
  duration_min: number;
  content_url: string;
};

const jobPrompt = `Tu es analyste RH agricole au Cameroun. Lis ce document (appel à candidatures, annonce, liste d'offres) et extrais TOUTES les offres d'emploi exploitables.
Pour chaque offre :
- title : intitulé du poste (max 90 caractères)
- description : missions, profil recherché, conditions, contact (3-8 phrases, français simple)
- category : un mot parmi "agriculture", "elevage", "transformation", "logistique", "commerce", "numerique", "formation", "autre"
- location : ville/région si indiquée, sinon ""
- salary_cfa : salaire mensuel en FCFA (nombre entier) si indiqué, sinon null

Retourne UNIQUEMENT du JSON strict :
{"summary":"résumé court du document","jobs":[{"title":"","description":"","category":"agriculture","location":"","salary_cfa":null}]}`;

const trainingPrompt = `Tu es ingénieur pédagogique agricole au Cameroun. Lis ce document (programme, curriculum, catalogue de formations) et extrais TOUS les modules de formation exploitables.
Pour chaque module :
- title : titre du module (max 90 caractères)
- description : objectifs, contenu, public cible (3-8 phrases, français simple)
- category : thématique courte (ex : "cereales", "elevage", "maraichage", "transformation", "gestion")
- duration_min : durée estimée en minutes (nombre entier, estime si absent)
- content_url : lien vidéo/document si présent dans le texte, sinon ""

Retourne UNIQUEMENT du JSON strict :
{"summary":"résumé court du document","trainings":[{"title":"","description":"","category":"","duration_min":30,"content_url":""}]}`;

async function callGateway(prompt: string, filename: string, dataUrl: string) {
  const key = process.env['LOVABLE_API_KEY'];
  if (!key) throw new Error("LOVABLE_API_KEY manquant");

  const isPdf = dataUrl.startsWith("data:application/pdf");
  const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
  if (isPdf) content.push({ type: "file", file: { filename, file_data: dataUrl } });
  else content.push({ type: "image_url", image_url: { url: dataUrl } });

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": key },
    body: JSON.stringify({
      model: "google/gemini-3-pro-preview",
      messages: [{ role: "user", content }],
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    const txt = await res.text();
    if (res.status === 429) throw new Error("Trop de requêtes IA, réessayez dans un instant.");
    if (res.status === 402) throw new Error("Crédits IA épuisés — rechargez l'espace de travail.");
    throw new Error(`Analyse impossible (${res.status}): ${txt.slice(0, 200)}`);
  }

  const json = await res.json();
  const raw = json.choices?.[0]?.message?.content ?? "{}";
  try {
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return {};
  }
}

const inputSchema = z
  .object({ filename: z.string().min(1), data_url: z.string().min(50) })
  .parse.bind(
    z.object({ filename: z.string().min(1), data_url: z.string().min(50) }),
  );

async function assertAdmin(context: unknown) {
  const { supabase, userId } = context as { supabase: any; userId: string };
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!isAdmin) throw new Error("Accès réservé aux administrateurs");
}

/** Analyse IA d'un document d'offres d'emploi (PDF/image) → offres structurées. */
export const analyzeJobDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const parsed = await callGateway(jobPrompt, data.filename, data.data_url);
    const list: any[] = Array.isArray(parsed.jobs) ? parsed.jobs : [];
    const jobs: ParsedJob[] = list
      .map((j: any) => ({
        title: String(j?.title ?? "").trim().slice(0, 140),
        description: String(j?.description ?? "").trim(),
        category: String(j?.category ?? "agriculture").trim() || "agriculture",
        location: String(j?.location ?? "").trim(),
        salary_cfa: Number.isFinite(Number(j?.salary_cfa)) && Number(j?.salary_cfa) > 0 ? Math.round(Number(j.salary_cfa)) : null,
      }))
      .filter((j) => j.title);
    return { summary: String(parsed.summary ?? ""), jobs };
  });

/** Analyse IA d'un programme de formation (PDF/image) → modules structurés. */
export const analyzeTrainingDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const parsed = await callGateway(trainingPrompt, data.filename, data.data_url);
    const list: any[] = Array.isArray(parsed.trainings) ? parsed.trainings : [];
    const trainings: ParsedTraining[] = list
      .map((t: any) => ({
        title: String(t?.title ?? "").trim().slice(0, 140),
        description: String(t?.description ?? "").trim(),
        category: String(t?.category ?? "").trim(),
        duration_min: Number.isFinite(Number(t?.duration_min)) && Number(t?.duration_min) > 0 ? Math.round(Number(t.duration_min)) : 30,
        content_url: String(t?.content_url ?? "").trim(),
      }))
      .filter((t) => t.title);
    return { summary: String(parsed.summary ?? ""), trainings };
  });
