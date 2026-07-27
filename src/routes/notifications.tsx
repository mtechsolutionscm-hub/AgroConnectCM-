import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Bell, Check } from "lucide-react";
import { dateShort } from "@/lib/format";

export const Route = createFileRoute("/notifications")({
  head: () => ({ meta: [{ title: "Notifications — AgroConnect" }] }),
  component: NotifPage,
});

function NotifPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: notifs = [] } = useQuery({
    queryKey: ["notifs", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("notifications").select("*")
        .eq("user_id", user!.id).order("created_at", { ascending: false }).limit(50);
      return data ?? [];
    },
  });

  const markAll = async () => {
    if (!user) return;
    await supabase.from("notifications").update({ read: true }).eq("user_id", user.id).eq("read", false);
    qc.invalidateQueries({ queryKey: ["notifs"] });
  };
  const markOne = async (id: string) => {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["notifs"] });
  };

  if (!user) return null;

  return (
    <div className="container-app py-10">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-3xl font-bold">Notifications</h1>
        <Button variant="outline" size="sm" onClick={markAll}><Check className="mr-1 h-4 w-4" />Tout marquer lu</Button>
      </div>
      {notifs.length === 0 ? (
        <Card className="grid place-items-center gap-3 p-16 text-center">
          <Bell className="h-10 w-10 text-muted-foreground" />
          <p className="text-muted-foreground">Vous êtes à jour.</p>
        </Card>
      ) : (
        <ul className="grid gap-2">
          {(notifs as { id: string; title: string; body: string | null; link: string | null; read: boolean; created_at: string }[]).map((n) => (
            <li key={n.id}>
              <Card
                className={`flex items-start gap-3 p-4 transition-colors ${n.read ? "" : "border-primary/40 bg-primary/5"}`}
                onClick={() => markOne(n.id)}
              >
                <div className={`mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full ${n.read ? "bg-muted" : "bg-primary text-primary-foreground"}`}>
                  <Bell className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold">{n.title}</p>
                  {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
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
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    Voir
                  </button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
