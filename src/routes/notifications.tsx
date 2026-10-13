import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bell, Check, Trash2 } from "lucide-react";
import { dateShort } from "@/lib/format";

export const Route = createFileRoute("/notifications")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Notifications — AgroConnect" }] }),
  component: NotifPage,
});

type Notif = {
  id: string; title: string; body: string | null;
  link: string | null; read: boolean; created_at: string;
};

type Category = "all" | "unread" | "orders" | "sales" | "listings" | "coop" | "other";

function classify(n: Notif): Exclude<Category, "all" | "unread"> {
  const t = `${n.title} ${n.body ?? ""}`.toLowerCase();
  const l = (n.link ?? "").toLowerCase();
  if (t.includes("vente") || t.includes("nouvelle commande") || t.includes("commande de ")) return "sales";
  if (l.startsWith("/listings") || t.includes("produit") || t.includes("annonce") || t.includes("marché")) return "listings";
  if (l.startsWith("/orders") || t.includes("commande") || t.includes("livraison") || t.includes("livreur")) return "orders";
  if (l.startsWith("/cooperatives") || t.includes("coopérative") || t.includes("tontine") || t.includes("adhésion")) return "coop";
  return "other";
}

const FILTERS: { id: Category; label: string }[] = [
  { id: "all", label: "Tout" },
  { id: "unread", label: "Non lues" },
  { id: "orders", label: "Commandes" },
  { id: "sales", label: "Ventes" },
  { id: "listings", label: "Listings" },
  { id: "coop", label: "Coopérative" },
  { id: "other", label: "Autres" },
];

function NotifPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Category>("all");

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: notifs = [] } = useQuery({
    queryKey: ["notifs", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("notifications").select("*")
        .eq("user_id", user!.id).order("created_at", { ascending: false }).limit(200);
      return (data ?? []) as Notif[];
    },
  });

  // Realtime updates
  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`notif-page-${user.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["notifs"] }))
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [user, qc]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: notifs.length, unread: 0, orders: 0, sales: 0, listings: 0, coop: 0, other: 0 };
    for (const n of notifs) {
      if (!n.read) c.unread++;
      c[classify(n)]++;
    }
    return c;
  }, [notifs]);

  const filtered = useMemo(() => {
    if (filter === "all") return notifs;
    if (filter === "unread") return notifs.filter((n) => !n.read);
    return notifs.filter((n) => classify(n) === filter);
  }, [notifs, filter]);

  const markAll = async () => {
    if (!user) return;
    await supabase.from("notifications").update({ read: true }).eq("user_id", user.id).eq("read", false);
    qc.invalidateQueries({ queryKey: ["notifs"] });
  };
  const markOne = async (id: string) => {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["notifs"] });
  };
  const clearRead = async () => {
    if (!user) return;
    if (!confirm("Supprimer toutes les notifications lues ?")) return;
    await supabase.from("notifications").delete().eq("user_id", user.id).eq("read", true);
    qc.invalidateQueries({ queryKey: ["notifs"] });
  };

  if (!user) return null;

  return (
    <div className="container-app py-8 sm:py-10">
      <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-bold sm:text-3xl">Notifications</h1>
          <p className="text-xs text-muted-foreground">
            {counts.all} au total · <span className="font-semibold text-primary">{counts.unread} non lues</span>
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={markAll} disabled={counts.unread === 0}>
            <Check className="mr-1 h-4 w-4" /><span className="hidden sm:inline">Tout lire</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={clearRead}>
            <Trash2 className="mr-1 h-4 w-4" /><span className="hidden sm:inline">Purger lues</span>
          </Button>
        </div>
      </div>

      {/* Filter chips */}
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              filter === f.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"
            }`}
          >
            {f.label} <span className="ml-1 opacity-70">{counts[f.id] ?? 0}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Card className="grid place-items-center gap-3 p-12 text-center sm:p-16">
          <Bell className="h-10 w-10 text-muted-foreground" />
          <p className="text-muted-foreground">Aucune notification dans cette catégorie.</p>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {filtered.map((n) => {
            const cat = classify(n);
            return (
              <li key={n.id}>
                <Card
                  className={`flex cursor-pointer items-start gap-3 p-4 transition-colors ${n.read ? "" : "border-primary/40 bg-primary/5"}`}
                  onClick={() => markOne(n.id)}
                >
                  <div className={`mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full ${n.read ? "bg-muted" : "bg-primary text-primary-foreground"}`}>
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{n.title}</p>
                      <Badge variant="outline" className="text-[10px] uppercase">{cat}</Badge>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
                    </div>
                    {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">{dateShort(n.created_at)}</p>
                  </div>
                  {n.link && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        markOne(n.id);
                        const href = n.link!;
                        if (/^https?:\/\//i.test(href)) window.location.href = href;
                        else nav({ to: href, replace: false } as never);
                      }}
                      className="shrink-0 text-sm font-semibold text-primary hover:underline"
                    >
                      Voir
                    </button>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
