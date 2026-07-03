import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Sparkles, Send, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { RoleGuard } from "@/components/role-guard";

export const Route = createFileRoute("/agribot")({
  head: () => ({
    meta: [
      { title: "AgriBot — Conseiller IA AgroConnect" },
      { name: "description", content: "Assistant IA agricole : conseils culturaux, calendrier, climat, marché — personnalisés selon votre région et votre rôle." },
    ],
  }),
  component: () => <RoleGuard allow={["farmer", "transformer", "cooperative", "admin"]}><AgriBotPage /></RoleGuard>,
});

const SUGGESTIONS = [
  "Quand semer le maïs dans l'Adamaoua ?",
  "Comment lutter contre la chenille légionnaire ?",
  "Conseils pour vendre au meilleur prix ce mois-ci",
  "Que faire en cas de sécheresse prolongée ?",
];

function AgriBotPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [profile, setProfile] = useState<{ region: string; country: string; role: string }>({ region: "Adamaoua", country: "Cameroun", role: "Producteur" });
  const scrollRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState("");

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: p } = await supabase.from("profiles").select("region,country").eq("id", user.id).maybeSingle();
      const { data: r } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      const roleLabels: Record<string, string> = {
        farmer: "Producteur", cooperative: "Coopérative", transformer: "Transformateur",
        transporter: "Transporteur", customer: "Acheteur", admin: "Administrateur",
      };
      const primary = (r ?? [])[0]?.role as string | undefined;
      setProfile({
        region: p?.region ?? "Adamaoua",
        country: p?.country ?? "Cameroun",
        role: primary ? (roleLabels[primary] ?? primary) : "Producteur",
      });
    })();
  }, [user]);

  const { messages, sendMessage, status } = useChat({
    id: "agribot-main",
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ messages }) => ({
        body: { messages, role: profile.role, region: profile.region, country: profile.country },
      }),
    }),
    onError: (e) => toast.error(e.message || "Erreur AgriBot"),
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  const busy = status === "submitted" || status === "streaming";

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    setInput("");
    sendMessage({ text: text.trim() });
  };

  const renderText = (m: UIMessage) =>
    m.parts.map((p, i) => p.type === "text" ? <ReactMarkdown key={i}>{p.text}</ReactMarkdown> : null);

  if (!user) return null;

  return (
    <div className="mx-auto flex h-[calc(100vh-3.5rem)] max-w-4xl flex-col px-4 pb-4 lg:h-[calc(100vh-4rem)] lg:py-6">
      <div className="mb-4 flex items-center gap-3 pt-4 lg:pt-0">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-black">AgriBot</h1>
          <p className="text-xs text-muted-foreground">Conseiller IA · {profile.role} · {profile.region}, {profile.country}</p>
        </div>
      </div>

      <Card ref={scrollRef as never} className="flex-1 overflow-y-auto bg-white/60 p-4 lg:p-6">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="grid h-16 w-16 place-items-center rounded-3xl bg-leaf/20 text-leaf">
              <Sparkles className="h-8 w-8" />
            </div>
            <p className="mt-4 font-display text-lg font-bold">Comment puis-je vous aider ?</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Posez une question sur vos cultures, l'élevage, la météo, les prix ou la vente.
            </p>
            <div className="mt-6 grid w-full max-w-lg gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)}
                  className="rounded-xl border border-border bg-white p-3 text-left text-sm font-medium hover:border-primary hover:bg-primary/5">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
                {m.role !== "user" && (
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                    <Sparkles className="h-4 w-4" />
                  </div>
                )}
                <div className={`prose prose-sm max-w-[85%] rounded-2xl px-4 py-2.5 ${
                  m.role === "user"
                    ? "bg-primary text-primary-foreground [&_*]:text-primary-foreground"
                    : "bg-muted text-foreground"
                }`}>
                  {renderText(m)}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> AgriBot réfléchit…
              </div>
            )}
          </div>
        )}
      </Card>

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="mt-3 flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Posez votre question…"
          disabled={busy}
          className="flex-1 rounded-xl border-border bg-white"
        />
        <Button type="submit" disabled={busy || !input.trim()} className="rounded-xl bg-primary">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
