import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const rowSchema = z.object({
  full_name: z.string().max(160).optional().default(""),
  phone: z.string().max(40).optional().default(""),
  role: z.string().max(60).optional().default(""),
  id_number: z.string().max(60).optional().default(""),
  region: z.string().max(80).optional().default(""),
  filiere: z.string().max(120).optional().default(""),
});

export type RosterRow = z.infer<typeof rowSchema>;

export type ValidatedMember = RosterRow & {
  valid: boolean;
  issues: string;
};

/**
 * Validation IA d'une liste de membres importée depuis un CSV / Excel sur /form.
 * L'IA normalise les noms, les numéros de téléphone camerounais et les rôles,
 * puis signale les lignes incomplètes ou en doublon.
 */
export const validateMemberRoster = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ rows: z.array(rowSchema).min(1).max(500) }).parse(input),
  )
  .handler(async ({ data }) => {
    const key = process.env['LOVABLE_API_KEY'];
    if (!key) throw new Error("LOVABLE_API_KEY manquant");

    const prompt = `Tu valides une liste de membres d'une coopérative agricole camerounaise.
Pour chaque ligne fournie :
- normalise full_name (Prénom Nom, casse correcte),
- normalise phone au format camerounais +237XXXXXXXXX quand c'est possible,
- normalise role parmi "president", "treasurer", "secretary", "member" (défaut "member"),
- valid = false si le nom est absent/illisible, si le téléphone est manifestement invalide, ou si la ligne est un doublon,
- issues = courte explication en français (vide si tout va bien).

Lignes (JSON) :
${JSON.stringify(data.rows).slice(0, 60000)}

Retourne UNIQUEMENT du JSON strict :
{"members":[{"full_name":string,"phone":string,"role":string,"id_number":string,"region":string,"filiere":string,"valid":boolean,"issues":string}],"summary":string}`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": key },
      body: JSON.stringify({
        model: "google/gemini-3.6-flash",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) {
      if (res.status === 429) throw new Error("Trop de requêtes IA, réessayez dans un instant.");
      if (res.status === 402) throw new Error("Crédits IA épuisés — contactez l'administrateur.");
      throw new Error(`Validation IA impossible (${res.status})`);
    }
    const json = await res.json();
    const raw = json.choices?.[0]?.message?.content ?? "{}";
    let parsed: any;
    try {
      parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      parsed = {};
    }
    const list: any[] = Array.isArray(parsed.members) ? parsed.members : [];
    const members: ValidatedMember[] = (list.length ? list : data.rows).map((m: any) => ({
      full_name: String(m.full_name ?? ""),
      phone: String(m.phone ?? ""),
      role: String(m.role ?? "member"),
      id_number: String(m.id_number ?? ""),
      region: String(m.region ?? ""),
      filiere: String(m.filiere ?? ""),
      valid: m.valid === undefined ? !!String(m.full_name ?? "").trim() : !!m.valid,
      issues: String(m.issues ?? ""),
    }));
    return {
      members,
      summary: String(parsed.summary ?? ""),
      valid_count: members.filter((m) => m.valid).length,
      total: members.length,
    };
  });
