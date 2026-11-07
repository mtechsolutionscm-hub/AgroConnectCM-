import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ListingImageUploader } from "@/components/listing-image-uploader";
import { toast } from "sonner";
import { fcfa } from "@/lib/format";
import { ImageIcon, Pencil, Search, Trash2 } from "lucide-react";

type Listing = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  unit: string | null;
  price_cfa: number;
  stock: number;
  region: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  is_active: boolean;
  seller_id: string;
  min_order_qty: number;
};

const PLACEHOLDER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'><rect width='200' height='200' fill='%23f1f5f9'/><g fill='%2394a3b8'><circle cx='100' cy='80' r='24'/><path d='M40 170l40-50 30 30 20-25 30 45z'/></g></svg>`,
  );

export function AdminListings() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Listing | null>(null);

  const { data: listings = [], isLoading } = useQuery({
    queryKey: ["admin-all-listings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("listings")
        .select("id,title,description,category,unit,price_cfa,stock,region,image_url,image_urls,is_active,seller_id,min_order_qty")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Listing[];
    },
  });

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return listings;
    return listings.filter((l) =>
      [l.title, l.category, l.region].filter(Boolean).some((v) => String(v).toLowerCase().includes(s)),
    );
  }, [listings, q]);

  const saveMut = useMutation({
    mutationFn: async (draft: Listing) => {
      const imgs = draft.image_urls ?? [];
      const { error } = await supabase
        .from("listings")
        .update({
          title: draft.title,
          description: draft.description ?? undefined,
          category: draft.category ?? undefined,
          unit: draft.unit ?? undefined,
          price_cfa: Number(draft.price_cfa) || 0,
          stock: Number(draft.stock) || 0,
          min_order_qty: Math.max(1, Number(draft.min_order_qty) || 1),
          region: draft.region,
          image_urls: imgs,
          image_url: imgs[0] ?? null,
          is_active: !!draft.is_active,
        })
        .eq("id", draft.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Produit mis à jour");
      qc.invalidateQueries({ queryKey: ["admin-all-listings"] });
      qc.invalidateQueries({ queryKey: ["listings"] });
      qc.invalidateQueries({ queryKey: ["listing"] });
      qc.invalidateQueries({ queryKey: ["my-listings"] });
      qc.invalidateQueries({ queryKey: ["cart"] });
      qc.invalidateQueries({ queryKey: ["cart-checkout"] });
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleMut = useMutation({
    mutationFn: async (l: Listing) => {
      const { error } = await supabase.from("listings").update({ is_active: !l.is_active }).eq("id", l.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-all-listings"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("listings").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Produit supprimé");
      qc.invalidateQueries({ queryKey: ["admin-all-listings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold">Tous les produits</h2>
            <p className="text-xs text-muted-foreground">
              {listings.length} produit{listings.length > 1 ? "s" : ""} — cliquez « Éditer » pour modifier photos, prix et stock.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…" className="pl-8" />
          </div>
        </div>
      </Card>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Aucun produit.</Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((l) => {
            const imgs = l.image_urls ?? [];
            const cover = l.image_url ?? imgs[0] ?? null;
            const missing = imgs.length === 0;
            return (
              <Card key={l.id} className="overflow-hidden">
                <div className="relative aspect-video bg-muted">
                  {cover ? (
                    <img src={cover} alt={l.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
                      <ImageIcon className="h-8 w-8" />
                      <span className="text-[11px] uppercase tracking-wider">Aucune photo</span>
                    </div>
                  )}
                  <div className="absolute left-2 top-2 flex gap-1">
                    <Badge variant={l.is_active ? "default" : "secondary"}>
                      {l.is_active ? "Actif" : "Inactif"}
                    </Badge>
                    {missing && <Badge variant="destructive">Sans photo</Badge>}
                  </div>
                </div>
                <div className="space-y-2 p-3">
                  <div>
                    <p className="line-clamp-1 font-semibold">{l.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {l.region ?? "—"} · {l.category ?? "—"}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold">{fcfa(l.price_cfa)} / {l.unit || "u"}</span>
                    <span className="text-xs text-muted-foreground">Stock : {l.stock}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="outline" onClick={() => setEditing(l)}>
                      <Pencil className="mr-1 h-3.5 w-3.5" />Éditer
                    </Button>
                    <div className="flex items-center gap-1 text-xs">
                      <Switch checked={l.is_active} onCheckedChange={() => toggleMut.mutate(l)} />
                      <span className="text-muted-foreground">Actif</span>
                    </div>
                    <Button
                      size="sm" variant="ghost" className="ml-auto text-destructive"
                      onClick={() => { if (confirm("Supprimer ce produit ?")) deleteMut.mutate(l.id); }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Éditer le produit</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div>
                <Label>Photos</Label>
                <p className="mb-2 text-xs text-muted-foreground">
                  Ajoutez, réordonnez ou supprimez les photos. La première photo est la couverture affichée aux acheteurs.
                </p>
                <ListingImageUploader
                  listingId={editing.id}
                  value={editing.image_urls ?? []}
                  onChange={(urls) => setEditing({ ...editing, image_urls: urls })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label>Titre</Label>
                  <Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <Label>Description</Label>
                  <Textarea
                    rows={3}
                    value={editing.description ?? ""}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Prix (FCFA)</Label>
                  <Input
                    type="number" min={0}
                    value={editing.price_cfa}
                    onChange={(e) => setEditing({ ...editing, price_cfa: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>Unité</Label>
                  <Input value={editing.unit ?? ""} onChange={(e) => setEditing({ ...editing, unit: e.target.value })} />
                </div>
                <div>
                  <Label>Stock</Label>
                  <Input
                    type="number" min={0}
                    value={editing.stock}
                    onChange={(e) => setEditing({ ...editing, stock: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>Commande minimum</Label>
                  <Input
                    type="number" min={1}
                    value={editing.min_order_qty ?? 1}
                    onChange={(e) => setEditing({ ...editing, min_order_qty: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>Région</Label>
                  <Input value={editing.region ?? ""} onChange={(e) => setEditing({ ...editing, region: e.target.value })} />
                </div>
                <div>
                  <Label>Catégorie</Label>
                  <Input value={editing.category ?? ""} onChange={(e) => setEditing({ ...editing, category: e.target.value })} />
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <Switch
                    checked={editing.is_active}
                    onCheckedChange={(v) => setEditing({ ...editing, is_active: v })}
                  />
                  <Label className="!m-0">Actif</Label>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Annuler</Button>
            <Button onClick={() => editing && saveMut.mutate(editing)} disabled={saveMut.isPending}>
              {saveMut.isPending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { PLACEHOLDER as LISTING_PLACEHOLDER };
