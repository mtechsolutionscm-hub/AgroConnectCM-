import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Users, MapPin, Check, X, LogOut, Percent } from "lucide-react";
import { toast } from "sonner";
import { fcfa } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { updateCoopCommission } from "@/lib/admin.functions";

import { RedirectRoles } from "@/components/redirect-roles";

export const Route = createFileRoute("/cooperatives/$id")({
  component: () => <RedirectRoles roles={["admin"]} to="/admin"><CoopDetail /></RedirectRoles>,
});

function CoopDetail() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const updateCommFn = useServerFn(updateCoopCommission);

  const { data: coop } = useQuery({
    queryKey: ["coop", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("cooperatives").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: members = [] } = useQuery({
    queryKey: ["coop-members", id],
    queryFn: async () => {
      const { data } = await supabase.from("cooperative_members")
        .select("id, user_id, joined_at").eq("cooperative_id", id);
      return data ?? [];
    },
  });

  const { data: requests = [] } = useQuery({
    queryKey: ["coop-requests", id, user?.id],
    enabled: !!user && !!coop && coop.owner_id === user.id,
    queryFn: async () => {
      const { data } = await supabase.from("cooperative_join_requests")
        .select("id, user_id, status, message, created_at")
        .eq("cooperative_id", id).eq("status", "pending");
      return data ?? [];
    },
  });

  const { data: listings = [] } = useQuery({
    queryKey: ["coop-listings", id],
    queryFn: async () => {
      const { data } = await supabase.from("listings").select("*")
        .eq("cooperative_id", id).eq("is_active", true).limit(12);
      return data ?? [];
    },
  });

  const { data: myReq } = useQuery({
    queryKey: ["coop-my-req", id, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("cooperative_join_requests")
        .select("id, status").eq("cooperative_id", id).eq("user_id", user!.id).maybeSingle();
      return data;
    },
  });

  const isMember = !!members.find((m: { user_id: string }) => m.user_id === user?.id);
  const isOwner = user && coop && coop.owner_id === user.id;

  const requestJoin = async () => {
    if (!user) return;
    const { error } = await supabase.from("cooperative_join_requests")
      .insert({ cooperative_id: id, user_id: user.id, message: msg });
    if (error) return toast.error(error.message);
    toast.success("Demande envoyée !");
    qc.invalidateQueries({ queryKey: ["coop-my-req"] });
  };

  const decide = async (reqId: string, status: "approved" | "rejected") => {
    const { error } = await supabase.from("cooperative_join_requests").update({ status }).eq("id", reqId);
    if (error) return toast.error(error.message);
    toast.success(status === "approved" ? "Membre accepté" : "Refusé");
    qc.invalidateQueries({ queryKey: ["coop-requests"] });
    qc.invalidateQueries({ queryKey: ["coop-members"] });
  };

  const leave = async () => {
    if (!user) return;
    await supabase.from("cooperative_members").delete().eq("cooperative_id", id).eq("user_id", user.id);
    toast.success("Vous avez quitté la coopérative");
    qc.invalidateQueries({ queryKey: ["coop-members"] });
  };

  if (!coop) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;

  return (
    <div className="container-app py-10">
      <Link to="/cooperatives" className="text-sm text-muted-foreground hover:text-primary">← Toutes les coopératives</Link>

      <Card className="mt-4 overflow-hidden p-0">
        <div className="bg-gradient-to-br from-primary to-forest p-8 text-cream">
          <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-cream/15 backdrop-blur">
            <Users className="h-7 w-7" />
          </div>
          <h1 className="font-display text-3xl font-black">{coop.name}</h1>
          <p className="mt-2 text-cream/80">{coop.description}</p>
          <div className="mt-4 flex flex-wrap gap-4 text-sm text-cream/70">
            {(coop.region || coop.country) && (
              <span className="flex items-center gap-1"><MapPin className="h-4 w-4" /> {[coop.region, coop.country].filter(Boolean).join(", ")}</span>
            )}
            <span>{members.length} membre{members.length > 1 ? "s" : ""}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border/50 p-4">
          {isOwner ? (
            <Badge className="bg-gold/20 text-gold-foreground">Vous êtes propriétaire</Badge>
          ) : isMember ? (
            <Button variant="outline" size="sm" onClick={leave}><LogOut className="mr-1 h-4 w-4" />Quitter</Button>
          ) : myReq ? (
            <Badge>{myReq.status === "pending" ? "Demande en attente" : `Demande ${myReq.status}`}</Badge>
          ) : user ? (
            <div className="flex flex-1 gap-2">
              <Textarea rows={1} placeholder="Message (optionnel)" value={msg} onChange={(e) => setMsg(e.target.value)} className="min-h-9" />
              <Button onClick={requestJoin}>Demander à rejoindre</Button>
            </div>
          ) : (
            <Button asChild><Link to="/auth">Se connecter pour rejoindre</Link></Button>
          )}
        </div>
      </Card>

      {isOwner && (
        <CoopCommissionCard
          coopId={coop.id}
          initial={Number(coop.commission_pct ?? 0)}
          onSave={async (v: number) => {
            await updateCommFn({ data: { coop_id: coop.id, commission_pct: v }});
            toast.success("Commission mise à jour");
            qc.invalidateQueries({ queryKey: ["coop", id] });
          }}
        />
      )}


      {isOwner && requests.length > 0 && (
        <Card className="mt-6 p-5">
          <h2 className="mb-3 font-display text-lg font-bold">Demandes en attente ({requests.length})</h2>
          <ul className="space-y-2">
            {requests.map((r) => {
              const rr = r as { id: string; user_id: string; message: string | null };
              return (
                <li key={rr.id} className="flex items-center justify-between rounded-lg bg-muted/40 p-3">
                  <div>
                    <p className="font-medium">Membre {rr.user_id.slice(0, 8)}</p>
                    {rr.message && <p className="text-sm text-muted-foreground">{rr.message}</p>}
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" onClick={() => decide(rr.id, "approved")}><Check className="h-4 w-4" /></Button>
                    <Button size="sm" variant="outline" onClick={() => decide(rr.id, "rejected")}><X className="h-4 w-4" /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 font-display text-lg font-bold">Membres</h2>
          {members.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun membre pour l'instant.</p>
          ) : (
            <ul className="space-y-2">
              {members.map((m) => {
                const mm = m as { id: string; user_id: string };
                return (
                  <li key={mm.id} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2">
                    <div className="grid h-8 w-8 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                      {mm.user_id.slice(0, 1).toUpperCase()}
                    </div>
                    <span className="text-sm">Membre {mm.user_id.slice(0, 8)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-display text-lg font-bold">Produits de la coopérative</h2>
          {listings.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune annonce.</p>
          ) : (
            <ul className="space-y-2">
              {listings.map((l) => {
                const ll = l as { id: string; title: string; price_cfa: number; unit: string; stock: number };
                return (
                  <li key={ll.id}>
                    <Link to="/listings/$id" params={{ id: ll.id }} className="flex items-center justify-between rounded-lg bg-muted/30 p-3 hover:bg-muted">
                      <div>
                        <p className="font-medium">{ll.title}</p>
                        <p className="text-xs text-muted-foreground">{ll.stock} en stock</p>
                      </div>
                      <span className="font-display font-bold text-primary">{fcfa(ll.price_cfa)}/{ll.unit}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function CoopCommissionCard({ initial, onSave }: { coopId: string; initial: number; onSave: (v: number) => Promise<void> }) {
  const [val, setVal] = useState(String(initial));
  const [saving, setSaving] = useState(false);
  return (
    <Card className="mt-6 p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
        <Percent className="h-5 w-5 text-primary" />Commission de la coopérative
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Perçue sur chaque commande d'un produit de la coopérative, en plus de la commission plateforme.
      </p>
      <div className="flex items-end gap-3">
        <div className="flex-1 max-w-[160px]">
          <Label>Pourcentage (%)</Label>
          <Input type="number" step="0.5" min="0" max="30"
            value={val} onChange={(e) => setVal(e.target.value)} />
        </div>
        <Button disabled={saving} onClick={async () => {
          setSaving(true);
          try { await onSave(Number(val)); } catch (e: any) { toast.error(e.message); }
          finally { setSaving(false); }
        }}>{saving ? "…" : "Enregistrer"}</Button>
      </div>
    </Card>
  );
}
