/**
 * Routage IA : OpenRouter (modèles gratuits) en priorité, bascule automatique
 * vers la passerelle Lovable si OpenRouter est absent ou en échec.
 * Usage serveur uniquement (ne jamais importer côté client).
 */

export type ChatMessage = { role: string; content: unknown };

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

// Modèles gratuits OpenRouter connus (les anciens slugs :free ont été retirés par OpenRouter).
export const OPENROUTER_FREE_MODELS = [
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-26b-a4b-it:free",
];

// Modèles gratuits capables de lire des images.
export const OPENROUTER_VISION_MODELS = [
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-26b-a4b-it:free",
  "dots-studio/dots-3-note-preview:free",
];

const LOVABLE_FALLBACK_MODEL = "openai/gpt-6-astra";

// Découverte dynamique des modèles gratuits (cache 1 h) pour survivre aux retraits de slugs.
let freeCache: { at: number; text: string[]; vision: string[] } | null = null;
const EXCLUDE = /safety|guard|code|inkling|flint/i;
async function discoverFree(): Promise<{ text: string[]; vision: string[] }> {
  if (freeCache && Date.now() - freeCache.at < 3600_000) return freeCache;
  try {
    const r = await fetch("https://openrouter.ai/api/v1/models", { signal: AbortSignal.timeout(5000) });
    const d = (await r.json()) as { data: { id: string; architecture?: { input_modalities?: string[] } }[] };
    const free = d.data.filter((m) => m.id.endsWith(":free") && !EXCLUDE.test(m.id));
    freeCache = {
      at: Date.now(),
      text: free.map((m) => m.id),
      vision: free.filter((m) => m.architecture?.input_modalities?.includes("image")).map((m) => m.id),
    };
    return freeCache;
  } catch {
    return { text: [], vision: [] };
  }
}

async function callOpenRouter(body: Record<string, unknown>, vision = false): Promise<any | null> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  const disc = await discoverFree();
  const preferred = vision ? OPENROUTER_VISION_MODELS : OPENROUTER_FREE_MODELS;
  const extra = vision ? disc.vision : disc.text;
  const models = [...new Set([...preferred.filter((m) => !extra.length || extra.includes(m)), ...extra])].slice(0, 6);
  const deadline = Date.now() + 45_000;
  for (const model of models) {
    if (Date.now() >= deadline) break;
    try {
      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        signal: AbortSignal.timeout(Math.min(15_000, deadline - Date.now())),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
          "HTTP-Referer": "https://www.agroconnectcm.com",
          "X-Title": "AgroConnect",
        },
        body: JSON.stringify({
          ...body,
          model,
          ...(vision ? { plugins: [{ id: "file-parser", pdf: { engine: "pdf-text" } }] } : {}),
        }),
      });
      if (res.status === 401) return null; // clé invalide
      if (!res.ok) continue; // 404 retiré, 429 saturé, 403 restreint → modèle suivant
      const json = await res.json().catch(() => null);
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content === "string" && content.trim()) return json;
    } catch {
      // réseau / timeout : modèle suivant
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
  /** Never use a billable provider when the caller requires free OpenRouter. */
  freeOnly?: boolean;
}): Promise<{ json: any; provider: "openrouter" | "lovable" }> {
  const { vision, fallbackModel, freeOnly, ...payload } = body;
  const or = await callOpenRouter(payload, vision);
  if (or) return { json: or, provider: "openrouter" };
  if (freeOnly) throw new Error("OpenRouter gratuit est momentanément indisponible. Réessayez dans un instant.");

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
