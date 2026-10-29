/**
 * Routage IA : OpenRouter (modèles gratuits) en priorité, bascule automatique
 * vers la passerelle Lovable si OpenRouter est absent ou en échec.
 * Usage serveur uniquement (ne jamais importer côté client).
 */

export type ChatMessage = { role: string; content: unknown };

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

// Modèles gratuits OpenRouter, par ordre de préférence.
export const OPENROUTER_FREE_MODELS = [
  "meta-llama/llama-3.3-70b-instruct:free",
  "deepseek/deepseek-chat-v3-0324:free",
  "google/gemma-3-27b-it:free",
];

// Modèles gratuits capables de lire images / PDF.
export const OPENROUTER_VISION_MODELS = [
  "google/gemma-3-27b-it:free",
  "qwen/qwen2.5-vl-72b-instruct:free",
  "meta-llama/llama-4-maverick:free",
];

const LOVABLE_FALLBACK_MODEL = "openai/gpt-6-astra";

async function callOpenRouter(body: Record<string, unknown>, vision = false): Promise<Response | null> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  for (const model of vision ? OPENROUTER_VISION_MODELS : OPENROUTER_FREE_MODELS) {
    try {
      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
          "HTTP-Referer": "https://www.agroconnectcm.com",
          "X-Title": "AgroConnect",
        },
        body: JSON.stringify({
          ...body,
          model,
          // Analyse PDF côté OpenRouter (moteur gratuit pdf-text).
          ...(vision ? { plugins: [{ id: "file-parser", pdf: { engine: "pdf-text" } }] } : {}),
        }),
      });
      if (res.ok) return res;
      // 404 = modèle indisponible → essayer le suivant ; 401 = clé invalide → inutile de continuer
      if (res.status === 401 || res.status === 403) return null;
    } catch {
      // réseau : essayer le modèle suivant
    }
  }
  return null;
}

async function callLovable(body: Record<string, unknown>, model = LOVABLE_FALLBACK_MODEL): Promise<Response> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("Aucune clé IA configurée (OPENROUTER_API_KEY / LOVABLE_API_KEY)");
  return fetch(LOVABLE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({ ...body, model }),
  });
}

/**
 * Appel chat/completions avec bascule : OpenRouter gratuit d'abord, Lovable ensuite.
 * Renvoie la réponse HTTP OK, ou lève une Error explicite.
 */
export async function aiChatCompletion(body: {
  messages: ChatMessage[];
  response_format?: { type: string };
  /** true si le message contient une image ou un PDF */
  vision?: boolean;
  /** modèle Lovable de secours */
  fallbackModel?: string;
}): Promise<{ json: any; provider: "openrouter" | "lovable" }> {
  const { vision, fallbackModel, ...payload } = body;
  const or = await callOpenRouter(payload, vision);
  if (or) return { json: await or.json(), provider: "openrouter" };

  const lv = await callLovable(payload, fallbackModel);
  if (!lv.ok) {
    const txt = await lv.text();
    if (lv.status === 429) throw new Error("Trop de requêtes IA, réessayez dans un instant.");
    if (lv.status === 402) throw new Error("Crédits IA épuisés — rechargez l'espace de travail.");
    throw new Error(`IA indisponible (${lv.status}): ${txt.slice(0, 200)}`);
  }
  return { json: await lv.json(), provider: "lovable" };
}

/** Configuration d'un provider AI SDK : OpenRouter si clé présente, sinon Lovable. */
export function aiSdkProviderConfig():
  | { source: "openrouter"; baseURL: string; apiKey: string; model: string; headers?: Record<string, string> }
  | { source: "lovable"; baseURL: string; apiKey: string; model: string; headers?: Record<string, string> } {
  const orKey = process.env.OPENROUTER_API_KEY;
  if (orKey) {
    return {
      source: "openrouter",
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: orKey,
      model: OPENROUTER_FREE_MODELS[0],
      headers: { "HTTP-Referer": "https://www.agroconnectcm.com", "X-Title": "AgroConnect" },
    };
  }
  const key = process.env.LOVABLE_API_KEY;
  if (!key) throw new Error("Aucune clé IA configurée");
  return {
    source: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey: key,
    model: "openai/gpt-6-astra",
    headers: { "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
  };
}
