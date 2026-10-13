import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { createOpenAI } from "@ai-sdk/openai";

type ChatBody = {
  messages?: unknown;
  threadId?: string;
  role?: string;
  region?: string;
  country?: string;
};

const RUN_ID = "X-Lovable-AIG-Run-ID";

const systemPrompt = (role: string, region: string, country: string) => `Tu es AgriBot, le conseiller agricole numérique d'AgroConnect. Réponds dans la langue de l'utilisateur (français ou anglais), simplement et concrètement.

Profil de l'utilisateur :
- Rôle : ${role}
- Région : ${region}
- Pays : ${country}

Tes domaines : agroécologie, pratiques culturales adaptées au climat local, calendrier des semis, gestion de l'eau, protection intégrée, élevage, transformation post-récolte, coopératives, crédit agricole, débouchés marché, opportunités d'emplois verts.

Si l'utilisateur joint un document ou une photo (bulletin, facture, photo de plante malade, fiche technique), analyse-le et réponds en t'appuyant sur son contenu.

Règles :
- Réponses courtes (3-6 phrases) sauf demande explicite.
- Cite des exemples concrets pour la région ${region} quand pertinent.
- Ne donne jamais de diagnostic médical/vétérinaire définitif — recommande un professionnel.
- Utilise le markdown pour les listes.`;

export const Route = createFileRoute("/api/chat")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as ChatBody;
        if (!Array.isArray(body.messages) || body.messages.length > 100) return new Response("messages required", { status: 400 });
        // Only user/assistant turns from the caller; system instructions stay server-owned.
        body.messages = (body.messages as Array<{ role?: unknown }>).filter(
          (m) => m && (m.role === "user" || m.role === "assistant"),
        );
        const clean = (v: unknown, fallback: string) =>
          typeof v === "string" && /^[\p{L}\p{N} '’\-]{1,40}$/u.test(v.trim()) ? v.trim() : fallback;
        const ALLOWED_ROLES = ["Producteur", "Transformateur", "Transporteur", "Coopérative", "Acheteur", "Visiteur", "Administrateur", "farmer", "transformer", "transporter", "cooperative", "buyer", "admin", "visitor"];
        body.role = ALLOWED_ROLES.includes(String(body.role)) ? String(body.role) : "Producteur";
        body.region = clean(body.region, "Adamaoua");
        body.country = clean(body.country, "Cameroun");

        const key = process.env.LOVABLE_API_KEY;
        if (!key) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Identify caller (member via bearer token, visitor via IP)
        let userId: string | null = null;
        const auth = request.headers.get("authorization");
        if (auth?.startsWith("Bearer ")) {
          const { data } = await supabaseAdmin.auth.getUser(auth.slice(7));
          userId = data.user?.id ?? null;
        }
        const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
        const limit = userId ? 30 : 10;
        const subject = userId ? `user:${userId}` : `ip:${ip}`;
        const { data: used, error: qErr } = await supabaseAdmin.rpc("agribot_consume", { _subject: subject, _limit: limit });
        if (qErr) return new Response("Quota indisponible", { status: 500 });
        if (used == null) {
          return new Response(
            userId
              ? `Limite quotidienne atteinte (${limit} messages). Revenez demain. / Daily limit reached.`
              : `Limite visiteur atteinte (${limit} messages/jour). Créez un compte gratuit pour 30 messages/jour. / Visitor limit reached — sign up for more.`,
            { status: 429 },
          );
        }
        const remaining = String(limit - (used as number));

        // Persist for members
        const msgs = body.messages as UIMessage[];
        const threadId = userId && body.threadId ? body.threadId : null;
        if (threadId) {
          const { data: conv } = await supabaseAdmin.from("agribot_conversations").select("id,title").eq("id", threadId).eq("user_id", userId!).maybeSingle();
          if (!conv) return new Response("Discussion introuvable", { status: 404 });
          const last = msgs[msgs.length - 1];
          if (last?.role === "user") {
            const text = last.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("\n");
            const parts = last.parts.map((p) => (p.type === "file" ? { type: "file", mediaType: p.mediaType, filename: p.filename } : p));
            const { error } = await supabaseAdmin.from("agribot_messages").insert({ conversation_id: threadId, user_id: userId!, role: "user", content: text, parts: parts as never });
            if (error) console.error("agribot save user msg", error);
            const upd: { updated_at: string; title?: string } = { updated_at: new Date().toISOString() };
            if (conv.title.startsWith("Nouvelle")) upd.title = text.slice(0, 60) || "Document";
            await supabaseAdmin.from("agribot_conversations").update(upd).eq("id", threadId);
          }
        }

        // Choix du fournisseur : OpenRouter (gratuit) d'abord, Lovable en repli.
        // Préflight minimal pour vérifier qu'OpenRouter répond avant de streamer.
        const orKey = process.env.OPENROUTER_API_KEY;
        let useOpenRouter = false;
        if (orKey) {
          const { aiChatCompletion } = await import("@/lib/ai.server");
          try {
            const probe = await aiChatCompletion({ messages: [{ role: "user", content: "ping" }] });
            useOpenRouter = probe.provider === "openrouter";
          } catch {
            useOpenRouter = false;
          }
        }

        let runId = request.headers.get(RUN_ID)?.trim() || undefined;
        const provider = useOpenRouter
          ? createOpenAI({
              baseURL: "https://openrouter.ai/api/v1",
              apiKey: orKey!,
              headers: { "HTTP-Referer": "https://www.agroconnectcm.com", "X-Title": "AgroConnect" },
            })
          : createOpenAI({
              baseURL: "https://ai.gateway.lovable.dev/v1",
              apiKey: key,
              headers: { "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
              fetch: async (input, init) => {
                const headers = new Headers(init?.headers);
                if (runId && !headers.has(RUN_ID)) headers.set(RUN_ID, runId);
                const res = await fetch(input, { ...init, headers });
                runId ??= res.headers.get(RUN_ID)?.trim() || undefined;
                return res;
              },
            });

        try {
          const result = streamText({
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            model: (useOpenRouter
              ? provider.chat("meta-llama/llama-3.3-70b-instruct:free")
              : provider.responses("openai/gpt-6-astra")) as any,
            system: systemPrompt(body.role ?? "Producteur", body.region ?? "Adamaoua", body.country ?? "Cameroun"),
            messages: await convertToModelMessages(body.messages as UIMessage[]),
            abortSignal: request.signal,
            providerOptions: useOpenRouter
              ? undefined
              : {
                  openai: {
                    forceReasoning: true,
                    reasoningEffort: "low",
                    reasoningSummary: "auto",
                    store: false,
                    include: ["reasoning.encrypted_content"],
                  },
                },
          });
          return result.toUIMessageStreamResponse({
            originalMessages: msgs,
            headers: { "X-AgriBot-Remaining": remaining },
            onError: (err) => {
              const status = (err as { statusCode?: number })?.statusCode;
              if (status === 402) return "AgriBot est momentanément indisponible : crédits IA épuisés. / AgriBot is temporarily unavailable (AI credits exhausted).";
              if (status === 429) return "Trop de demandes, réessayez dans un instant. / Too many requests, please retry shortly.";
              if (status === 403) return "Accès IA refusé pour cet espace. / AI access denied for this workspace.";
              return "Erreur AgriBot, réessayez. / AgriBot error, please retry.";
            },
            onFinish: async ({ responseMessage }) => {
              if (!threadId) return;
              const text = responseMessage.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("\n");
              const parts = responseMessage.parts.filter((p) => p.type === "text");
              const { error } = await supabaseAdmin.from("agribot_messages").insert({ conversation_id: threadId, user_id: userId!, role: "assistant", content: text, parts: parts as never });
              if (error) console.error("agribot save assistant msg", error);
            },
          });
        } catch (e) {
          const msg = e instanceof Error ? e.message : "AI error";
          return new Response(msg, { status: 500 });
        }
      },
    },
  },
});
