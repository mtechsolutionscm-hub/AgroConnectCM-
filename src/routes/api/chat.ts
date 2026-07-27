import "@tanstack/start-client-core/dist/esm/serverRoute.js";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";

type ChatBody = {
  messages?: unknown;
  role?: string;
  region?: string;
  country?: string;
};

const systemPrompt = (role: string, region: string, country: string) => `Tu es AgriBot, le conseiller agricole numérique d'AgroConnect. Tu réponds en français simple et concret.

Profil de l'utilisateur :
- Rôle : ${role}
- Région : ${region}
- Pays : ${country}

Tes domaines : agroécologie, pratiques culturales adaptées au climat local, calendrier des semis, gestion de l'eau, protection intégrée, élevage, transformation post-récolte, coopératives, crédit agricole, débouchés marché, opportunités d'emplois verts.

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

        const gateway = createLovableAiGatewayProvider(key);
        const model = gateway("google/gemini-2.5-flash");

        try {
          const result = streamText({
            model,
            system: systemPrompt(body.role ?? "Producteur", body.region ?? "Adamaoua", body.country ?? "Cameroun"),
            messages: await convertToModelMessages(body.messages as UIMessage[]),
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
