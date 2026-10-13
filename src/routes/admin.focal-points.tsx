import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { dateShort } from "@/lib/format";
import { Plus, Search, Pencil, Trash2, History, ShieldAlert, Phone, MessageCircle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/focal-points")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Points focaux — Admin AgroConnect" }] }),
  component: FocalPointsAdmin,
});

const REGIONS = ["Adamaoua", "Nord", "Extrême-Nord", "Centre", "Littoral", "Ouest", "Sud-Ouest", "Nord-Ouest", "Est", "Sud"];
const COUNTRIES = ["Cameroun", "Nigéria", "Tchad", "RCA", "Gabon", "Congo", "Guinée équatoriale"];

type FP = {
  id: string;
  user_id: string;
  cooperative_id: string | null;
  region: string;
  country: string | null;
  phone: string | null;
  assigned_producers: number;
  active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type AuditRow = {
  id: string;
  focal_point_id: string | null;
  action: "INSERT" | "UPDATE" | "DELETE";
  actor_id: string | null;
  old_row: Record<string, unknown> | null;
  new_row: Record<string, unknown> | null;
  created_at: string;
};

const emptyForm = {
  user_id: "",
  cooperative_id: "",
  region: "Adamaoua",
  country: "Cameroun",
  phone: "",
  assigned_producers: 0,
  active: true,
  notes: "",
};

function FocalPointsAdmin() {
  const { user, roles, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    if (!loading && (!user || !roles.includes("admin"))) nav({ to: "/dashboard" });
  }, [loading, user, roles, nav]);

  const [q, setQ] = useState("");
  const [regionFilter, setRegionFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "inactive">("all");
  const [editing, setEditing] = useState<FP | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["admin-fp"],
    enabled: !!user && roles.includes("admin"),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("focal_points")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as FP[];
    },
  });

  const { data: audit = [] } = useQuery({
    queryKey: ["admin-fp-audit"],
    enabled: !!user && roles.includes("admin"),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("focal_points_audit")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as AuditRow[];
    },
  });

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (regionFilter !== "all" && r.region !== regionFilter) return false;
      if (countryFilter !== "all" && r.country !== countryFilter) return false;
      if (activeFilter === "active" && !r.active) return false;
      if (activeFilter === "inactive" && r.active) return false;
      if (needle) {
        const hay = `${r.phone ?? ""} ${r.region} ${r.country ?? ""} ${r.notes ?? ""} ${r.user_id}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [rows, q, regionFilter, countryFilter, activeFilter]);

  const openCreate = () => {
    setForm({ ...emptyForm, user_id: user?.id ?? "" });
    setEditing(null);
    setCreating(true);
  };
  const openEdit = (r: FP) => {
    setEditing(r);
    setForm({
      user_id: r.user_id,
      cooperative_id: r.cooperative_id ?? "",
      region: r.region,
      country: r.country ?? "Cameroun",
      phone: r.phone ?? "",
      assigned_producers: r.assigned_producers,
      active: r.active,
      notes: r.notes ?? "",
    });
    setCreating(true);
  };
  const closeDialog = () => {
    setCreating(false);
    setEditing(null);
  };

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        user_id: form.user_id.trim(),
        cooperative_id: form.cooperative_id.trim() || null,
        region: form.region,
        country: form.country || null,
        phone: form.phone.trim() || null,
        assigned_producers: Number(form.assigned_producers) || 0,
        active: form.active,
        notes: form.notes.trim() || null,
      };
      if (!payload.user_id) throw new Error("User ID requis");
      if (editing) {
        const { error } = await supabase.from("focal_points").update(payload).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("focal_points").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Point focal mis à jour" : "Point focal créé");
      qc.invalidateQueries({ queryKey: ["admin-fp"] });
      qc.invalidateQueries({ queryKey: ["admin-fp-audit"] });
      closeDialog();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("focal_points").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Point focal supprimé");
      qc.invalidateQueries({ queryKey: ["admin-fp"] });
      qc.invalidateQueries({ queryKey: ["admin-fp-audit"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (loading) return <div className="p-10 text-center text-muted-foreground">Chargement…</div>;
  if (!user || !roles.includes("admin")) {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-destructive" />
        <p className="text-muted-foreground">Accès réservé aux administrateurs.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 lg:py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-black lg:text-4xl">Points focaux</h1>
          <p className="mt-1 text-muted-foreground">Gestion des relais terrain — accès admin uniquement, protégé par RLS.</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <a href="/points-focaux" target="_blank" rel="noreferrer">Voir répertoire public</a>
          </Button>
          <Button onClick={openCreate} className="bg-primary">
            <Plus className="mr-1 h-4 w-4" />
            Nouveau point focal
          </Button>
        </div>
      </div>

      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">Points focaux ({rows.length})</TabsTrigger>
          <TabsTrigger value="audit">
            <History className="mr-1 h-4 w-4" />
            Journal d'audit ({audit.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-4">
          <Card className="mb-4 p-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="flex items-center gap-2 rounded-md border px-2">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Recherche (téléphone, notes, id…)"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="border-0 shadow-none focus-visible:ring-0"
                />
              </div>
              <Select value={regionFilter} onValueChange={setRegionFilter}>
                <SelectTrigger><SelectValue placeholder="Région" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les régions</SelectItem>
                  {REGIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={countryFilter} onValueChange={setCountryFilter}>
                <SelectTrigger><SelectValue placeholder="Pays" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les pays</SelectItem>
                  {COUNTRIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={activeFilter} onValueChange={(v) => setActiveFilter(v as typeof activeFilter)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="active">Actifs</SelectItem>
                  <SelectItem value="inactive">Inactifs</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </Card>

          {isLoading ? (
            <Card className="h-64 animate-pulse bg-muted/40" />
          ) : filtered.length === 0 ? (
            <Card className="p-10 text-center text-muted-foreground">Aucun point focal.</Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="p-3">Région / Pays</th>
                      <th className="p-3">Téléphone</th>
                      <th className="p-3">Producteurs</th>
                      <th className="p-3">Statut</th>
                      <th className="p-3">Mis à jour</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr key={r.id} className="border-t hover:bg-muted/20">
                        <td className="p-3">
                          <div className="font-medium">{r.region}</div>
                          <div className="text-xs text-muted-foreground">{r.country ?? "—"}</div>
                        </td>
                        <td className="p-3">
                          {r.phone ? (
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs">{r.phone}</span>
                              <a href={`tel:${r.phone}`} className="text-primary hover:underline" title="Appeler">
                                <Phone className="h-3.5 w-3.5" />
                              </a>
                              <a href={`https://wa.me/${r.phone.replace(/[^\d]/g, "")}`} target="_blank" rel="noreferrer"
                                 className="text-primary hover:underline" title="WhatsApp">
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          ) : "—"}
                        </td>
                        <td className="p-3">{r.assigned_producers}</td>
                        <td className="p-3">
                          <Badge variant={r.active ? "default" : "outline"}>
                            {r.active ? "Actif" : "Inactif"}
                          </Badge>
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">{dateShort(r.updated_at)}</td>
                        <td className="p-3">
                          <div className="flex justify-end gap-1">
                            <Button size="icon" variant="ghost" onClick={() => openEdit(r)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => {
                                if (confirm(`Supprimer le point focal ${r.region} ?`)) del.mutate(r.id);
                              }}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="audit" className="mt-4">
          {audit.length === 0 ? (
            <Card className="p-10 text-center text-muted-foreground">Aucun événement enregistré.</Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="p-3">Date</th>
                      <th className="p-3">Action</th>
                      <th className="p-3">Point focal</th>
                      <th className="p-3">Auteur</th>
                      <th className="p-3">Détail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.map((a) => {
                      const summary = summarize(a);
                      return (
                        <tr key={a.id} className="border-t align-top hover:bg-muted/20">
                          <td className="p-3 whitespace-nowrap text-xs text-muted-foreground">{dateShort(a.created_at)}</td>
                          <td className="p-3">
                            <Badge
                              variant={a.action === "DELETE" ? "destructive" : a.action === "INSERT" ? "default" : "outline"}
                            >
                              {a.action}
                            </Badge>
                          </td>
                          <td className="p-3 font-mono text-xs">{a.focal_point_id?.slice(0, 8) ?? "—"}</td>
                          <td className="p-3 font-mono text-xs">{a.actor_id?.slice(0, 8) ?? "système"}</td>
                          <td className="p-3 text-xs">{summary}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={creating} onOpenChange={(o) => { if (!o) closeDialog(); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Modifier le point focal" : "Nouveau point focal"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>User ID (auth)</Label>
              <Input value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} placeholder="uuid utilisateur" />
            </div>
            <div>
              <Label>Coopérative (ID, optionnel)</Label>
              <Input value={form.cooperative_id} onChange={(e) => setForm({ ...form, cooperative_id: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Région</Label>
                <Select value={form.region} onValueChange={(v) => setForm({ ...form, region: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{REGIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Pays</Label>
                <Select value={form.country} onValueChange={(v) => setForm({ ...form, country: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{COUNTRIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Téléphone</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <Label>Producteurs suivis</Label>
                <Input
                  type="number"
                  value={form.assigned_producers}
                  onChange={(e) => setForm({ ...form, assigned_producers: +e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={3} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
              />
              Actif
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={closeDialog}>Annuler</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? "Enregistrement…" : editing ? "Enregistrer" : "Créer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function summarize(a: AuditRow): string {
  if (a.action === "INSERT" && a.new_row) {
    const n = a.new_row as Record<string, unknown>;
    return `Création · ${n.region ?? ""} ${n.country ? "· " + n.country : ""}`;
  }
  if (a.action === "DELETE" && a.old_row) {
    const o = a.old_row as Record<string, unknown>;
    return `Suppression · ${o.region ?? ""} ${o.country ? "· " + o.country : ""}`;
  }
  if (a.action === "UPDATE" && a.old_row && a.new_row) {
    const o = a.old_row as Record<string, unknown>;
    const n = a.new_row as Record<string, unknown>;
    const changes: string[] = [];
    const keys = ["region", "country", "phone", "assigned_producers", "active", "notes", "cooperative_id"];
    for (const k of keys) {
      if (JSON.stringify(o[k]) !== JSON.stringify(n[k])) {
        changes.push(`${k}: ${JSON.stringify(o[k])} → ${JSON.stringify(n[k])}`);
      }
    }
    return changes.length ? changes.join(" · ") : "Modification";
  }
  return "—";
}
