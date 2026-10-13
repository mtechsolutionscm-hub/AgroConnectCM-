import "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";

const MAX = 14 * 1024 * 1024;

export const Route = createFileRoute("/api/transcribe")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env.LOVABLE_API_KEY;
        if (!key) return new Response("Missing LOVABLE_API_KEY", { status: 500 });
        const form = await request.formData();
        const file = form.get("file");
        const lang = String(form.get("language") ?? "");
        if (!(file instanceof File) || !file.size) return new Response("Audio vide", { status: 400 });
        if (file.size > MAX) return new Response("Enregistrement trop long (max ~14 Mo)", { status: 413 });

        const type = file.type.startsWith("audio/") ? file.type : "audio/webm";
        const out = new FormData();
        out.append("model", "google/gemini-3.5-transcribe");
        out.append("file", new File([await file.arrayBuffer()], "voice.webm", { type: type.split(";")[0] }));
        out.append("response_format", "json");
        out.append("stream", "true");
        if (lang === "fr" || lang === "en") out.append("language", lang);

        const res = await fetch("https://ai.gateway.lovable.dev/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "X-Lovable-AIG-SDK": "fetch" },
          body: out,
          signal: request.signal,
        });
        if (!res.ok || !res.body) {
          const txt = await res.text();
          return new Response(txt.slice(0, 300) || "Transcription impossible", { status: res.status });
        }
        return new Response(res.body, {
          headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
        });
      },
    },
  },
});
