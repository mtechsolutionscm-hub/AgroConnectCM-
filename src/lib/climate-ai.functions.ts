import { userHasRole } from "./role-check.server";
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

const REGIONS = ["Adamaoua", "Centre", "Est", "Extrême-Nord", "Littoral", "Nord", "Nord-Ouest", "Ouest", "Sud", "Sud-Ouest", "National"];

function normRegion(r: string): string {
  const s = r.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  const map: Record<string, string> = {
    adamaoua: "Adamaoua", adamawa: "Adamaoua", centre: "Centre", center: "Centre", est: "Est", east: "Est",
    extremenord: "Extrême-Nord", farnorth: "Extrême-Nord", littoral: "Littoral", nord: "Nord", north: "Nord",
    nordouest: "Nord-Ouest", northwest: "Nord-Ouest", ouest: "Ouest", west: "Ouest", sud: "Sud", south: "Sud",
    sudouest: "Sud-Ouest", southwest: "Sud-Ouest", national: "National", cameroun: "National", cameroon: "National",
  };
  return map[s] ?? r.trim();
}

function parseJson(raw: unknown): any {
  if (typeof raw !== "string") return raw ?? {};
  const cleaned = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try { return JSON.parse(cleaned); } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch { /* ignore */ } }
    return {};
  }
}

/**
 * Analyse d'un bulletin climatique (PDF, image ou texte) via Lovable AI Gateway.
 * Accessible à tous les administrateurs.
 */
export const analyzeClimateBulletin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ filename: z.string().min(1), data_url: z.string().min(20) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context as { supabase: any; userId: string };
    const isAdmin = await userHasRole(supabase, userId, "admin");
    if (!isAdmin) throw new Error("Accès réservé aux administrateurs");

    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY manquant");

    const today = new Date().toISOString().slice(0, 10);
    const prompt = `Tu es un analyste agro-climatique expert pour le Cameroun (ONACC, MINADER, Météo Cameroun). Date du jour : ${today}.
Lis ATTENTIVEMENT tout le document (texte, tableaux, cartes, légendes, graphiques ; transcris le texte des images/scans, en français ou en anglais).

Extrais TOUTES les informations essentielles et produis une alerte par région concernée (une alerte "National" si le bulletin est général).
Régions autorisées (écris exactement) : ${REGIONS.join(", ")}.

Pour chaque alerte :
- region
- title : court et précis (max 80 caractères), ex. "Fortes pluies et risques d'inondation"
- message : 2-5 phrases factuelles en français : phénomène, chiffres clés (mm de pluie, °C min/max, vents km/h, humidité, anomalies), départements/localités cités, période.
- severity : "info" (normal), "warning" (risque modéré), "critical" (risque élevé : inondation, sécheresse sévère, vents violents, canicule, invasion de ravageurs)
- advice : 3-5 conseils pratiques pour les agriculteurs et éleveurs de cette région (semis, cultures adaptées, irrigation/drainage, protection du bétail, récolte, stockage, santé)
- starts_at / ends_at : dates ISO AAAA-MM-JJ si indiquées ou déductibles de la période (décade, mois), sinon null

N'invente aucun chiffre absent du document. Traduis en français si le document est en anglais.
Retourne UNIQUEMENT du JSON strict :
{"period":"période couverte","alerts":[{"region":"","title":"","message":"","severity":"info","advice":"","starts_at":null,"ends_at":null}]}`;

    const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
    const url = data.data_url;
    if (url.startsWith("data:application/pdf")) {
      content.push({ type: "file", file: { filename: data.filename, file_data: url } });
    } else if (url.startsWith("data:image/")) {
      content.push({ type: "image_url", image_url: { url } });
    } else if (url.startsWith("data:text/")) {
      const b64 = url.split(",")[1] ?? "";
      const text = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
      content.push({ type: "text", text: `CONTENU DU DOCUMENT :\n${text.slice(0, 200000)}` });
    } else {
      throw new Error("Format non pris en charge (PDF, image ou texte)");
    }

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "google/gemini-3.1-pro-preview",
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
    const parsed = parseJson(json.choices?.[0]?.message?.content ?? "{}");

    const allowed = ["info", "warning", "critical"];
    const iso = (v: unknown) => {
      if (!v) return null;
      const d = new Date(String(v));
      return isNaN(d.getTime()) ? null : d.toISOString();
    };
    const alerts: ParsedClimateAlert[] = Array.isArray(parsed.alerts)
      ? parsed.alerts
          .map((a: any) => ({
            region: normRegion(String(a?.region ?? "")),
            title: String(a?.title ?? "").trim().slice(0, 120),
            message: String(a?.message ?? "").trim(),
            severity: (allowed.includes(a?.severity) ? a.severity : "info") as ParsedClimateAlert["severity"],
            advice: String(a?.advice ?? "").trim(),
            starts_at: iso(a?.starts_at),
            ends_at: iso(a?.ends_at),
          }))
          .filter((a: ParsedClimateAlert) => a.region && a.title)
      : [];

    return { period: String(parsed.period ?? ""), alerts };
  });
