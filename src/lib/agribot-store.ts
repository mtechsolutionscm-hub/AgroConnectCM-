import type { UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";

export type ThreadMeta = { id: string; title: string; updatedAt: string };
type LocalThread = ThreadMeta & { messages: UIMessage[] };

const KEY = "agribot-threads";
const readLocal = (): LocalThread[] => {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
};
const writeLocal = (t: LocalThread[]) => {
  localStorage.setItem(KEY, JSON.stringify(t));
  window.dispatchEvent(new Event("agribot-threads"));
};

export async function listThreads(userId: string | null): Promise<ThreadMeta[]> {
  if (!userId) return readLocal().map(({ id, title, updatedAt }) => ({ id, title, updatedAt })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const { data, error } = await supabase.from("agribot_conversations").select("id,title,updated_at").order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at }));
}

export async function createThread(userId: string | null): Promise<string> {
  if (!userId) {
    const id = crypto.randomUUID();
    writeLocal([{ id, title: "Nouvelle conversation", updatedAt: new Date().toISOString(), messages: [] }, ...readLocal()]);
    return id;
  }
  const { data, error } = await supabase.from("agribot_conversations").insert({ user_id: userId }).select("id").single();
  if (error) throw error;
  window.dispatchEvent(new Event("agribot-threads"));
  return data.id;
}

export async function deleteThread(userId: string | null, id: string) {
  if (!userId) return writeLocal(readLocal().filter((t) => t.id !== id));
  const { error } = await supabase.from("agribot_conversations").delete().eq("id", id);
  if (error) throw error;
  window.dispatchEvent(new Event("agribot-threads"));
}

export type LoadedMessage = UIMessage & { createdAt?: string };

export async function loadMessages(userId: string | null, id: string): Promise<LoadedMessage[] | null> {
  if (!userId) {
    const t = readLocal().find((x) => x.id === id);
    return t ? t.messages : null;
  }
  const { data: conv } = await supabase.from("agribot_conversations").select("id").eq("id", id).maybeSingle();
  if (!conv) return null;
  const { data, error } = await supabase.from("agribot_messages").select("id,role,content,parts,created_at").eq("conversation_id", id).order("created_at");
  if (error) throw error;
  return (data ?? []).map((r) => {
    const parts = Array.isArray(r.parts) && r.parts.length ? (r.parts as UIMessage["parts"]) : [{ type: "text" as const, text: r.content }];
    return {
      id: r.id, role: r.role as UIMessage["role"], createdAt: r.created_at,
      // stored file parts have no URL (not persisted) — show as label only
      parts: parts.map((p) => (p.type === "file" && !("url" in p && p.url) ? { type: "text" as const, text: `📎 ${(p as { filename?: string }).filename ?? "fichier"}` } : p)),
    };
  });
}

/** Visitors only: persist whole transcript locally (members are saved server-side). */
export function saveLocalMessages(id: string, messages: UIMessage[]) {
  const all = readLocal();
  const t = all.find((x) => x.id === id);
  if (!t) return;
  const firstUser = messages.find((m) => m.role === "user");
  const firstText = firstUser?.parts.find((p) => p.type === "text") as { text: string } | undefined;
  if (t.title.startsWith("Nouvelle") && firstText) t.title = firstText.text.slice(0, 60);
  // strip data URLs to keep storage small
  t.messages = messages.map((m) => ({
    ...m,
    metadata: { ...(m.metadata as object), createdAt: (m.metadata as { createdAt?: string })?.createdAt ?? new Date().toISOString() },
    parts: m.parts.map((p) => (p.type === "file" ? { type: "text" as const, text: `📎 ${p.filename ?? "fichier"}` } : p)),
  }));
  t.updatedAt = new Date().toISOString();
  writeLocal(all);
}
