import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Users, Plus, MapPin } from "lucide-react";
import { toast } from "sonner";

import { RedirectRoles } from "@/components/redirect-roles";

export const Route = createFileRoute("/cooperatives")({
  head: () => ({ meta: [{ title: "Coopératives — AgroConnect" }, { name: "description", content: "Découvrez et rejoignez les coopératives agricoles africaines partenaires d'AgroConnect." }] }),
  component: () => <RedirectRoles roles={["admin"]} to="/admin"><CoopsPage /></RedirectRoles>,
});

type Coop = { id: string; name: string; description: string | null; region: string | null; country: string | null; owner_id: string };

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

  const create = async () => {
    if (!user) { nav({ to: "/auth" }); return; }
    if (!form.name.trim()) return toast.error("Nom requis");
    const { error } = await supabase.from("cooperatives").insert({ ...form, owner_id: user.id });
    if (error) return toast.error(error.message);
    // Owner is also a member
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
        {user && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button disabled={!canCreate} title={canCreate ? "" : "Rôle producteur ou coopérative requis"}>
                <Plus className="mr-1 h-4 w-4" /> Créer une coopérative
              </Button>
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

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <Card key={i} className="h-40 animate-pulse bg-muted/50" />)}
        </div>
      ) : coops.length === 0 ? (
        <Card className="p-16 text-center text-muted-foreground">Aucune coopérative pour le moment.</Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {coops.map((c) => (
            <Card key={c.id} className="p-5 transition-all hover:-translate-y-0.5 hover:shadow-lift">
              <Link to="/cooperatives/$id" params={{ id: c.id }} className="block">
                <div className="mb-3 flex items-center justify-between">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-leaf/20 text-primary">
                    <Users className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-semibold text-muted-foreground">{counts[c.id] ?? 0} membres</span>
                </div>
                <h3 className="font-display text-lg font-bold">{c.name}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.description ?? "Aucune description."}</p>
                {(c.region || c.country) && (
                  <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3" /> {[c.region, c.country].filter(Boolean).join(", ")}
                  </p>
                )}
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
