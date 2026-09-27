import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { createOpenAI } from "@ai-sdk/openai";

type ChatBody = {
  messages?: unknown;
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
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as ChatBody;
        if (!Array.isArray(body.messages)) return new Response("messages required", { status: 400 });

        const key = process.env.LOVABLE_API_KEY;
        if (!key) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        let runId = request.headers.get(RUN_ID)?.trim() || undefined;
        const provider = createOpenAI({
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
            model: provider.responses("openai/gpt-6-astra") as any,
            system: systemPrompt(body.role ?? "Producteur", body.region ?? "Adamaoua", body.country ?? "Cameroun"),
            messages: await convertToModelMessages(body.messages as UIMessage[]),
            abortSignal: request.signal,
            providerOptions: {
              openai: {
                forceReasoning: true,
                reasoningEffort: "low",
                reasoningSummary: "auto",
                store: false,
                include: ["reasoning.encrypted_content"],
              },
            },
          });
          return result.toUIMessageStreamResponse({ originalMessages: body.messages as UIMessage[] });
        } catch (e) {
          const msg = e instanceof Error ? e.message : "AI error";
          return new Response(msg, { status: 500 });
        }
      },
    },
  },
});
