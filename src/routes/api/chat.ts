import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";
import { createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from "ai";

type ChatBody = {
  messages?: unknown;
  threadId?: string;
  role?: string;
  region?: string;
  country?: string;
};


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

        if (!process.env.OPENROUTER_API_KEY) return new Response("OpenRouter gratuit est indisponible. Réessayez plus tard.", { status: 503 });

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
        if (threadId && userId) {
          const { data: conv } = await supabaseAdmin.from("agribot_conversations").select("id,title").eq("id", threadId).eq("user_id", userId).maybeSingle();
          if (!conv) return new Response("Discussion introuvable", { status: 404 });
          const last = msgs[msgs.length - 1];
          if (last?.role === "user") {
            const text = last.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("\n");
            const parts = last.parts.map((p) => (p.type === "file" ? { type: "file", mediaType: p.mediaType, filename: p.filename } : p));
            const { error } = await supabaseAdmin.from("agribot_messages").insert({ conversation_id: threadId, user_id: userId, role: "user", content: text, parts: parts as never });
            if (error) console.error("agribot save user msg", error);
            const upd: { updated_at: string; title?: string } = { updated_at: new Date().toISOString() };
            if (conv.title.startsWith("Nouvelle")) upd.title = text.slice(0, 60) || "Document";
            await supabaseAdmin.from("agribot_conversations").update(upd).eq("id", threadId);
          }
        }

        try {
          const { aiChatCompletion } = await import("@/lib/ai.server");
          const messages = msgs.map(message => ({
            role: message.role,
            content: message.parts.flatMap(part => {
              if (part.type === "text") return [{ type: "text", text: part.text }];
              if (part.type === "file" && part.mediaType.startsWith("image/")) return [{ type: "image_url", image_url: { url: part.url } }] as any;
              if (part.type === "file" && part.mediaType === "application/pdf") return [{ type: "file", file: { filename: part.filename ?? "document.pdf", file_data: part.url } }] as any;
              return [];
            }),
          }));
          const vision = msgs.some(message => message.parts.some(part => part.type === "file"));
          const result = await aiChatCompletion({
            messages: [{ role: "system", content: systemPrompt(body.role ?? "Producteur", body.region ?? "Adamaoua", body.country ?? "Cameroun") }, ...messages],
            vision, freeOnly: true,
          });
          const text = result.json.choices[0].message.content as string;
          if (threadId && userId) {
            const { error } = await supabaseAdmin.from("agribot_messages").insert({
              conversation_id: threadId, user_id: userId, role: "assistant", content: text,
              parts: [{ type: "text", text }] as never,
            });
            if (error) console.error("agribot save assistant msg", error);
          }
          const stream = createUIMessageStream({
            execute: ({ writer }) => {
              const id = crypto.randomUUID();
              writer.write({ type: "start", messageId: id });
              writer.write({ type: "text-start", id });
              writer.write({ type: "text-delta", id, delta: text });
              writer.write({ type: "text-end", id });
              writer.write({ type: "finish" });
            },
          });
          return createUIMessageStreamResponse({ stream, headers: { "X-AgriBot-Remaining": remaining, "X-AgriBot-Provider": "openrouter", "X-AgriBot-Model": String(result.json.model ?? "free") } });
        } catch {
          return new Response("OpenRouter gratuit est momentanément indisponible. Réessayez dans un instant.", { status: 503 });
        }
      },
    },
  },
});
