import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * OCR + comparaison IA d'une pièce d'identité téléversée dans `kyc-documents`.
 * Utilise Lovable AI Gateway (Gemini vision) pour extraire nom / n° pièce puis
 * comparer avec les informations saisies dans /form.
 */
export const verifyKycDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        storage_path: z.string().min(3),
        expected_name: z.string().min(2),
        expected_id_number: z.string().optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY manquant");

    // Signed URL — lecture privée depuis le bucket kyc-documents.
    const { data: signed, error: sErr } = await supabase.storage
      .from("kyc-documents")
      .createSignedUrl(data.storage_path, 300);
    if (sErr || !signed) throw new Error("Document introuvable");

    // Télécharger et convertir en base64 (nano-banana accepte URL, mais le
    // bucket est privé et l'URL signée reste éphémère : plus sûr d'inliner).
    const fileRes = await fetch(signed.signedUrl);
    if (!fileRes.ok) throw new Error("Lecture document impossible");
    const contentType = fileRes.headers.get("content-type") || "image/jpeg";
    const buf = new Uint8Array(await fileRes.arrayBuffer());
    let b64 = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < buf.length; i += CHUNK) {
      b64 += String.fromCharCode(...buf.subarray(i, i + CHUNK));
    }
    const dataUrl = `data:${contentType};base64,${btoa(b64)}`;
    const isPdf = contentType.includes("pdf");

    const prompt = `Tu es un vérificateur KYC. Analyse cette pièce d'identité officielle (CNI, passeport, permis) et extrais :
- full_name : nom complet exactement comme affiché
- id_number : numéro visible sur la pièce
- doc_type : "CNI" | "passport" | "permis" | "autre"
- readable : true si le document est lisible et semble authentique, false sinon

Compare ensuite avec les données déclarées :
- Nom déclaré : "${data.expected_name}"
- N° déclaré : "${data.expected_id_number ?? "(non fourni)"}"

Retourne UNIQUEMENT du JSON strict :
{
  "full_name": string,
  "id_number": string,
  "doc_type": string,
  "readable": boolean,
  "name_match": boolean,
  "id_match": boolean,
  "confidence": number entre 0 et 1,
  "notes": string court en français
}`;

    const content: Array<Record<string, unknown>> = [
      { type: "text", text: prompt },
    ];
    if (isPdf) {
      content.push({
        type: "file",
        file: { filename: "id.pdf", file_data: dataUrl },
      });
    } else {
      content.push({ type: "image_url", image_url: { url: dataUrl } });
    }

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": key,
      },
      body: JSON.stringify({
        model: "google/gemini-3.6-flash",
        messages: [{ role: "user", content }],
        response_format: { type: "json_object" },
      }),
    });

    if (!res.ok) {
      const txt = await res.text();
      if (res.status === 429) throw new Error("Trop de requêtes IA, réessayez dans un instant.");
      if (res.status === 402) throw new Error("Crédits IA épuisés — contactez l'administrateur.");
      throw new Error(`Vérification IA impossible (${res.status}): ${txt.slice(0, 200)}`);
    }
    const json = await res.json();
    const raw = json.choices?.[0]?.message?.content ?? "{}";
    let parsed: any;
    try {
      parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      parsed = { readable: false, notes: "Réponse IA illisible" };
    }
    return {
      full_name: String(parsed.full_name ?? ""),
      id_number: String(parsed.id_number ?? ""),
      doc_type: String(parsed.doc_type ?? "autre"),
      readable: !!parsed.readable,
      name_match: !!parsed.name_match,
      id_match: !!parsed.id_match,
      confidence: Number(parsed.confidence ?? 0),
      notes: String(parsed.notes ?? ""),
    };
  });
