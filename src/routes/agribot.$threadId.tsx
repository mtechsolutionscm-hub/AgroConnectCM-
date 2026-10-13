import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Sprout, Send, Loader2, Paperclip, Mic, Square, FileText, X } from "lucide-react";
import { toast } from "sonner";
import { loadMessages, saveLocalMessages, type LoadedMessage } from "@/lib/agribot-store";

export const Route = createFileRoute("/agribot/$threadId")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Discussion — AgriBot" }, { name: "description", content: "Discussion avec AgriBot, le conseiller agricole IA d'AgroConnect." }] }),
  component: ThreadPage,
});

const SUGGESTIONS = [
  "Quand semer le maïs dans l'Adamaoua ?",
  "How do I fight fall armyworm?",
  "Conseils pour vendre au meilleur prix ce mois-ci",
  "What to do during a long drought?",
];

const fmtTime = (iso?: string) => iso ? new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

function ThreadPage() {
  const { threadId } = Route.useParams();
  const { user, loading } = useAuth();
  const [initial, setInitial] = useState<LoadedMessage[] | null | undefined>(undefined);
  useEffect(() => {
    if (loading) return;
    setInitial(undefined);
    loadMessages(user?.id ?? null, threadId).then(setInitial).catch(() => setInitial(null));
  }, [threadId, user?.id, loading]);
  if (initial === undefined) return <div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (initial === null) return <div className="grid flex-1 place-items-center text-sm text-muted-foreground">Discussion introuvable. <Link to="/agribot" className="text-primary underline">Retour</Link></div>;
  return <AgriBotPage key={threadId} threadId={threadId} initial={initial} />;
}
function AgriBotPage({ threadId, initial }: { threadId: string; initial: LoadedMessage[] }) {
  const { user } = useAuth();
  const [remaining, setRemaining] = useState<string | null>(null);
  const times = useRef<Record<string, string>>(Object.fromEntries(initial.map((m) => [m.id, m.createdAt ?? (m.metadata as { createdAt?: string })?.createdAt ?? ""])));
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [profile, setProfile] = useState<{ region: string; country: string; role: string }>({ region: "Adamaoua", country: "Cameroun", role: "Producteur" });
  const scrollRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState("");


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
    id: threadId,
    messages: initial,
    transport: new DefaultChatTransport({
      api: "/api/chat",
      fetch: async (input, init) => {
        const { data } = await supabase.auth.getSession();
        const headers = new Headers(init?.headers);
        if (data.session) headers.set("Authorization", `Bearer ${data.session.access_token}`);
        const res = await fetch(input, { ...init, headers });
        const r = res.headers.get("X-AgriBot-Remaining"); if (r) setRemaining(r);
        if (!res.ok) throw new Error((await res.text()) || "Erreur AgriBot");
        return res;
      },
      prepareSendMessagesRequest: ({ messages }) => ({
        body: { messages, threadId, role: user ? profile.role : "Visiteur", region: profile.region, country: profile.country },
      }),
    }),
    onError: (e) => {
      const m = e.message || "";
      if (/402|payment_required|credits/i.test(m)) toast.error("AgriBot est momentanément indisponible (quota IA de la plateforme épuisé). Réessayez plus tard. / AgriBot is temporarily unavailable, please try later.");
      else if (/429|limite|limit/i.test(m) && m.length < 300) toast.error(m);
      else toast.error("AgriBot n'a pas pu répondre. Réessayez. / AgriBot could not answer, please retry.");
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  const busy = status === "submitted" || status === "streaming";
  messages.forEach((m) => { if (!times.current[m.id]) times.current[m.id] = new Date().toISOString(); });
  useEffect(() => {
    if (status !== "ready") return;
    inputRef.current?.focus();
    if (!user && messages.length) saveLocalMessages(threadId, messages.map((m) => ({ ...m, metadata: { createdAt: times.current[m.id] } })));
    if (user && messages.length) window.dispatchEvent(new Event("agribot-threads"));
  }, [status, messages, user, threadId]);
  const [files, setFiles] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [lang, setLang] = useState<"fr" | "en">("fr");
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);

  const isTextFile = (f: File) => f.type.startsWith("text/") || /\.(txt|csv|md|json)$/i.test(f.name);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const ok = Array.from(list).filter((f) => {
      if (f.size > 10 * 1024 * 1024) { toast.error(`${f.name} : max 10 Mo`); return false; }
      if (f.type.startsWith("image/") || f.type === "application/pdf" || isTextFile(f)) return true;
      toast.error(`${f.name} : format non pris en charge (images, PDF, TXT, CSV)`); return false;
    });
    setFiles((p) => [...p, ...ok].slice(0, 5));
  };

  const send = async (text: string) => {
    if ((!text.trim() && files.length === 0) || busy) return;
    const attach = files;
    setInput(""); setFiles([]);
    let body = text.trim();
    const binary: File[] = [];
    for (const f of attach) {
      if (isTextFile(f)) body += `\n\n--- ${f.name} ---\n${(await f.text()).slice(0, 20000)}`;
      else binary.push(f);
    }
    if (!body) body = "Analyse ce document et donne-moi des conseils.";
    if (binary.length) {
      const dt = new DataTransfer(); binary.forEach((f) => dt.items.add(f));
      sendMessage({ text: body, files: dt.files });
    } else sendMessage({ text: body });
  };

  const transcribe = async (blob: Blob) => {
    setTranscribing(true);
    try {
      const fd = new FormData();
      fd.append("file", new File([blob], "voice.webm", { type: "audio/webm" }));
      fd.append("language", lang);
      const res = await fetch("/api/transcribe", { method: "POST", body: fd });
      if (!res.ok || !res.body) throw new Error((await res.text()) || "Transcription impossible");
      const reader = res.body.getReader(); const dec = new TextDecoder();
      let buf = "", acc = "", final = "";
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n"); buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l.startsWith("data:")) continue;
          const d = l.slice(5).trim(); if (!d || d === "[DONE]") continue;
          try {
            const ev = JSON.parse(d);
            if (ev.type === "transcript.text.delta" && ev.delta) { acc += ev.delta; setInput(acc); }
            if (ev.type === "transcript.text.done" && typeof ev.text === "string") final = ev.text;
            if (ev.error) throw new Error(ev.error.message ?? "Erreur transcription");
          } catch (e) { if (e instanceof Error && e.message.includes("transcription")) throw e; }
        }
      }
      const t = (final || acc).trim();
      if (!t) toast.error(lang === "fr" ? "Aucune parole détectée" : "No speech detected");
      setInput(t);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Transcription impossible");
    } finally { setTranscribing(false); }
  };

  const toggleRec = async () => {
    if (recording) { recRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream); const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop()); setRecording(false);
        const blob = new Blob(chunks, { type: "audio/webm" });
        if (blob.size) transcribe(blob);
      };
      recRef.current = rec; rec.start(); setRecording(true);
    } catch { toast.error("Micro inaccessible — autorisez l'accès au microphone"); }
  };

  const renderText = (m: UIMessage) =>
    m.parts.map((p, i) => {
      if (p.type === "text") return <ReactMarkdown key={i}>{p.text}</ReactMarkdown>;
      if (p.type === "file") return p.mediaType?.startsWith("image/")
        ? <img key={i} src={p.url} alt={p.filename ?? ""} className="my-1 max-h-40 rounded-lg" />
        : <div key={i} className="my-1 flex items-center gap-1 text-xs opacity-80"><FileText className="h-3 w-3" />{p.filename ?? "document"}</div>;
      return null;
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex items-center gap-3">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-primary-foreground">
          <Sprout className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-black">AgriBot</h1>
          <p className="text-xs text-muted-foreground">{user ? `${profile.role} · ${profile.region}, ${profile.country}` : "Mode visiteur · 10 messages/jour"}{remaining !== null && ` · ${remaining} restant(s) aujourd'hui`}</p>
        </div>
      </div>

      <Card ref={scrollRef as never} className="flex-1 overflow-y-auto bg-white/60 p-4 lg:p-6">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="grid h-16 w-16 place-items-center rounded-3xl bg-leaf/20 text-leaf">
              <Sprout className="h-8 w-8" />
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
                    <Sprout className="h-4 w-4" />
                  </div>
                )}
                <div className={`prose prose-sm max-w-[85%] rounded-2xl px-4 py-2.5 ${
                  m.role === "user"
                    ? "bg-primary text-primary-foreground [&_*]:text-primary-foreground"
                    : "bg-muted text-foreground"
                }`}>
                  {renderText(m)}
                  <p className="mt-1 text-[10px] opacity-60">{fmtTime(times.current[m.id])}</p>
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

      <form onSubmit={(e) => { e.preventDefault(); send(input); }}
        className="mt-2 rounded-3xl border border-border bg-card px-3 pb-2 pt-2 shadow-sm focus-within:border-primary">
        {files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {files.map((f, i) => (
              <span key={i} className="flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-xs">
                <FileText className="h-3 w-3" /> <span className="max-w-[140px] truncate">{f.name}</span>
                <button type="button" aria-label="Retirer" onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
        )}
        <textarea
          ref={inputRef}
          autoFocus
          rows={1}
          value={input}
          onChange={(e) => { setInput(e.target.value); e.target.style.height = "auto"; e.target.style.height = `${Math.min(e.target.scrollHeight, 220)}px`; }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          placeholder={recording ? "Enregistrement… / Recording…" : transcribing ? "Transcription…" : "Écrivez ou dictez votre question… / Type or speak…"}
          className="max-h-[220px] w-full resize-none bg-transparent px-2 py-1 text-sm outline-none"
        />
        <input ref={fileRef} type="file" multiple hidden accept="image/*,application/pdf,.txt,.csv,.md,.json"
          onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <div className="mt-1 flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label="Joindre un fichier"
            disabled={busy} onClick={() => fileRef.current?.click()}>
            <Paperclip className="h-4 w-4" />
          </Button>
          <span className="flex-1" />
          <Button type="button" variant={recording ? "destructive" : "ghost"} size="icon" className="h-9 w-9 rounded-full"
            aria-label={recording ? "Arrêter" : "Dicter"} disabled={busy || transcribing} onClick={toggleRec}>
            {transcribing ? <Loader2 className="h-4 w-4 animate-spin" /> : recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Button type="submit" size="icon" disabled={busy || (!input.trim() && files.length === 0)} className="h-9 w-9 rounded-full">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}
