import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type ParsedClimateAlert = {
  region: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "critical";
  advice: string;
  starts_at?: string | null;
  ends_at?: string | null;
};

/**
 * Analyse automatique d'un bulletin climatique (PDF/image) via Lovable AI Gateway.
 * Retourne des alertes structurées par région + conseils pratiques aux agriculteurs.
 */
export const analyzeClimateBulletin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        filename: z.string().min(1),
        // data URL base64 (application/pdf ou image/*)
        data_url: z.string().min(50),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as { supabase: any; userId: string };

    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("Accès réservé aux administrateurs");

    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY manquant");

    const isPdf = data.data_url.startsWith("data:application/pdf");

    const prompt = `Tu es un analyste agro-climatique pour le Cameroun (ONACC / MINADER).
Lis ce bulletin et extrais TOUTES les alertes climatiques exploitables, une par région concernée.

Régions possibles : Adamaoua, Centre, Est, Extrême-Nord, Littoral, Nord, Nord-Ouest, Ouest, Sud, Sud-Ouest, ou "National".

Pour chaque alerte :
- region
- title : titre court (max 80 caractères)
- message : résumé factuel du phénomène (pluies, sécheresse, vents, températures…), 2-4 phrases
- severity : "info" (situation normale/informative), "warning" (risque modéré), "critical" (risque élevé pour les cultures/personnes)
- advice : conseils pratiques et concrets aux agriculteurs de cette région (semis, irrigation, drainage, protection du bétail, récolte, stockage), 2-4 phrases en français simple
- starts_at / ends_at : dates ISO 8601 si le bulletin les indique, sinon null

Retourne UNIQUEMENT du JSON strict :
{"period":"texte court de la période couverte","alerts":[{"region":"","title":"","message":"","severity":"info","advice":"","starts_at":null,"ends_at":null}]}`;

    const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
    if (isPdf) {
      content.push({ type: "file", file: { filename: data.filename, file_data: data.data_url } });
    } else {
      content.push({ type: "image_url", image_url: { url: data.data_url } });
    }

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
    let parsed: any;
    try {
      parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      parsed = {};
    }

    const allowed = ["info", "warning", "critical"];
    const alerts: ParsedClimateAlert[] = Array.isArray(parsed.alerts)
      ? parsed.alerts
          .map((a: any) => ({
            region: String(a?.region ?? "").trim(),
            title: String(a?.title ?? "").trim().slice(0, 120),
            message: String(a?.message ?? "").trim(),
            severity: (allowed.includes(a?.severity) ? a.severity : "info") as ParsedClimateAlert["severity"],
            advice: String(a?.advice ?? "").trim(),
            starts_at: a?.starts_at ? String(a.starts_at) : null,
            ends_at: a?.ends_at ? String(a.ends_at) : null,
          }))
          .filter((a: ParsedClimateAlert) => a.region && a.title)
      : [];

    return { period: String(parsed.period ?? ""), alerts };
  });
