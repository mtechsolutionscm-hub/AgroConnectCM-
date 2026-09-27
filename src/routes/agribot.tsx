import { createFileRoute, Link, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { createThread, deleteThread, listThreads, type ThreadMeta } from "@/lib/agribot-store";

export const Route = createFileRoute("/agribot")({
  head: () => ({
    meta: [
      { title: "AgriBot — Conseiller agricole IA gratuit | AgroConnect" },
      { name: "description", content: "Posez vos questions agricoles en français ou en anglais : cultures, élevage, climat, marchés. Gratuit, historique des discussions sauvegardé." },
      { property: "og:title", content: "AgriBot — Conseiller agricole IA" },
      { property: "og:description", content: "Assistant agricole bilingue FR/EN, ouvert à tous." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AgriBotLayout,
});

function AgriBotLayout() {
  const { user, loading } = useAuth();
  const uid = user?.id ?? null;
  const params = useParams({ strict: false }) as { threadId?: string };
  const nav = useNavigate();
  const [threads, setThreads] = useState<ThreadMeta[]>([]);

  const refresh = useCallback(() => { if (!loading) listThreads(uid).then(setThreads).catch(() => {}); }, [uid, loading]);
  useEffect(() => {
    refresh();
    window.addEventListener("agribot-threads", refresh);
    return () => window.removeEventListener("agribot-threads", refresh);
  }, [refresh]);

  const newThread = async () => {
    try { const id = await createThread(uid); nav({ to: "/agribot/$threadId", params: { threadId: id } }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
  };
  const remove = async (id: string) => {
    if (!confirm("Supprimer cette discussion ?")) return;
    await deleteThread(uid, id);
    if (params.threadId === id) nav({ to: "/agribot" });
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-3.5rem)] max-w-6xl gap-4 px-4 py-4 lg:h-[calc(100vh-4rem)] lg:py-6">
      <aside className="hidden w-64 shrink-0 flex-col rounded-2xl border border-border bg-card p-3 md:flex">
        <Button onClick={newThread} className="mb-3 w-full rounded-xl"><Plus className="mr-1 h-4 w-4" /> Nouvelle discussion</Button>
        <p className="mb-1 px-1 text-[11px] font-bold uppercase text-muted-foreground">Historique</p>
        <div className="flex-1 space-y-1 overflow-y-auto">
          {threads.length === 0 && <p className="px-1 text-xs text-muted-foreground">Aucune discussion.</p>}
          {threads.map((t) => (
            <div key={t.id} className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm ${params.threadId === t.id ? "bg-primary/10 font-semibold" : "hover:bg-muted"}`}>
              <Link to="/agribot/$threadId" params={{ threadId: t.id }} className="min-w-0 flex-1">
                <span className="block truncate">{t.title}</span>
                <span className="block text-[10px] text-muted-foreground">{new Date(t.updatedAt).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
              </Link>
              <button type="button" aria-label="Supprimer" onClick={() => remove(t.id)} className="opacity-0 group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5 text-muted-foreground" /></button>
            </div>
          ))}
        </div>
        {!user && (
          <p className="mt-2 rounded-lg bg-muted p-2 text-[11px] text-muted-foreground">
            Visiteur : 10 messages/jour, historique dans ce navigateur. <Link to="/auth" className="font-semibold text-primary">Connectez-vous</Link> pour 30/jour et un historique sauvegardé.
          </p>
        )}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mb-2 flex gap-2 md:hidden">
          <Button size="sm" onClick={newThread} className="rounded-xl"><Plus className="mr-1 h-4 w-4" /> Nouvelle</Button>
          <select className="min-w-0 flex-1 rounded-xl border border-border bg-card px-2 text-sm" value={params.threadId ?? ""}
            onChange={(e) => e.target.value && nav({ to: "/agribot/$threadId", params: { threadId: e.target.value } })}>
            <option value="">Historique…</option>
            {threads.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </div>
        <Outlet />
      </div>
    </div>
  );
}

export { MessageSquare };
