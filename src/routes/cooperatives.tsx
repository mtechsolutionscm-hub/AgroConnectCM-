import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Users, Plus, MapPin, UserPlus, Check, Clock } from "lucide-react";
import { toast } from "sonner";

import { RedirectRoles } from "@/components/redirect-roles";

export const Route = createFileRoute("/cooperatives")({
  head: () => ({ meta: [{ title: "Coopératives — AgroConnect" }, { name: "description", content: "Découvrez et rejoignez les coopératives agricoles africaines partenaires d'AgroConnect." }] }),
  component: () => <RedirectRoles roles={["admin"]} to="/admin"><CoopsPage /></RedirectRoles>,
});

type Coop = { id: string; name: string; description: string | null; region: string | null; country: string | null; owner_id: string; commission_pct: number };

function CoopsPage() {
  const { user, roles } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", region: "", country: "Cameroun" });

  const { data: coops = [], isLoading } = useQuery({
    queryKey: ["coops"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cooperatives").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Coop[];
    },
  });

  const { data: counts = {} } = useQuery({
    queryKey: ["coop-counts"],
    queryFn: async () => {
      const { data } = await supabase.from("cooperative_members").select("cooperative_id");
      const map: Record<string, number> = {};
      (data ?? []).forEach((r: { cooperative_id: string }) => { map[r.cooperative_id] = (map[r.cooperative_id] ?? 0) + 1; });
      return map;
    },
  });

  // Adhésions / demandes de l'utilisateur courant.
  const { data: myMemberships = new Set<string>() } = useQuery({
    queryKey: ["my-coop-memberships", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("cooperative_members")
        .select("cooperative_id").eq("user_id", user!.id);
      return new Set((data ?? []).map((r: { cooperative_id: string }) => r.cooperative_id));
    },
  });
  const { data: myPending = new Set<string>() } = useQuery({
    queryKey: ["my-coop-requests", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("cooperative_join_requests")
        .select("cooperative_id, status").eq("user_id", user!.id).eq("status", "pending");
      return new Set((data ?? []).map((r: { cooperative_id: string }) => r.cooperative_id));
    },
  });

  const joinMut = useMutation({
    mutationFn: async (coop_id: string) => {
      if (!user) throw new Error("Connexion requise");
      const { error } = await supabase.from("cooperative_join_requests")
        .insert({ cooperative_id: coop_id, user_id: user.id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Demande d'adhésion envoyée");
      qc.invalidateQueries({ queryKey: ["my-coop-requests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const create = async () => {
    if (!user) { nav({ to: "/auth" }); return; }
    if (!form.name.trim()) return toast.error("Nom requis");
    const { error } = await supabase.from("cooperatives").insert({ ...form, owner_id: user.id });
    if (error) return toast.error(error.message);
    toast.success("Coopérative créée !");
    setOpen(false); setForm({ name: "", description: "", region: "", country: "Cameroun" });
    qc.invalidateQueries({ queryKey: ["coops"] });
  };

  const canCreate = user && (roles.includes("cooperative") || roles.includes("admin") || roles.includes("farmer"));

  return (
    <div className="container-app py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Coopératives partenaires</h1>
          <p className="mt-1 text-muted-foreground">Rejoignez une coopérative pour mutualiser ventes, achats et formations.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="lg">
            <Link to="/form"><Plus className="mr-1 h-4 w-4" /> Enregistrer ma coopérative</Link>
          </Button>
          {user && canCreate && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">Création rapide (admin)</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Nouvelle coopérative</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Nom</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                  <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Région</Label><Input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
                    <div><Label>Pays</Label><Input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></div>
                  </div>
                  <Button className="w-full" onClick={create}>Créer</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <Card key={i} className="h-40 animate-pulse bg-muted/50" />)}
        </div>
      ) : coops.length === 0 ? (
        <Card className="p-16 text-center text-muted-foreground">Aucune coopérative pour le moment.</Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {coops.map((c) => {
            const isMember = myMemberships.has(c.id) || c.owner_id === user?.id;
            const isPending = myPending.has(c.id);
            return (
              <Card key={c.id} className="flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:shadow-lift">
                <Link to="/cooperatives/$id" params={{ id: c.id }} className="block">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-leaf/20 text-primary">
                      <Users className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-semibold text-muted-foreground">{counts[c.id] ?? 0} membres</span>
                  </div>
                  <h3 className="font-display text-lg font-bold">{c.name}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.description ?? "Aucune description."}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {(c.region || c.country) && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {[c.region, c.country].filter(Boolean).join(", ")}
                      </span>
                    )}
                    <Badge variant="secondary" className="font-semibold">
                      Commission {Number(c.commission_pct ?? 0).toFixed(1)}%
                    </Badge>
                  </div>
                </Link>
                <div className="mt-4">
                  {!user ? (
                    <Button asChild variant="outline" className="w-full">
                      <Link to="/auth">Se connecter pour rejoindre</Link>
                    </Button>
                  ) : isMember ? (
                    <Button variant="secondary" className="w-full" disabled>
                      <Check className="mr-2 h-4 w-4" /> Déjà membre
                    </Button>
                  ) : isPending ? (
                    <Button variant="outline" className="w-full" disabled>
                      <Clock className="mr-2 h-4 w-4" /> Demande en attente
                    </Button>
                  ) : (
                    <Button
                      className="w-full"
                      disabled={joinMut.isPending}
                      onClick={() => joinMut.mutate(c.id)}
                    >
                      <UserPlus className="mr-2 h-4 w-4" /> Rejoindre en un clic
                    </Button>
                  )}
                  <p className="mt-2 text-center text-[11px] text-muted-foreground">
                    Commission appliquée aux ventes : {Number(c.commission_pct ?? 0).toFixed(1)}% (définie par l'admin).
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
