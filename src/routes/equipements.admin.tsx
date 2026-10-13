import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { fcfa, dateShort } from "@/lib/format";
import { EQUIP_CATEGORIES, NEED_TYPES, EQUIP_STATUS, QUOTE_STATUS, SUPPLIER_STATUS, AVAILABILITY, catLabel } from "@/lib/equipment";

export const Route = createFileRoute("/equipements/admin")({
  staticData: { sitemap: false }, component: Admin });
const sb = supabase as any;
const sel = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

function Admin() {
  const { roles, loading } = useAuth();
  const [tab, setTab] = useState<"quotes" | "equip" | "supp">("quotes");
  if (loading) return null;
  if (!roles.includes("admin")) return <p className="py-10 text-center">Réservé aux administrateurs.</p>;
  return (
    <div>
      <div className="mb-4 flex gap-2">
        {([["quotes", "Demandes de devis"], ["equip", "Équipements"], ["supp", "Fournisseurs"]] as const).map(([k, t]) => (
          <Button key={k} variant={tab === k ? "default" : "outline"} onClick={() => setTab(k)}>{t}</Button>
        ))}
      </div>
      {tab === "quotes" && <Quotes />}{tab === "equip" && <Equipments />}{tab === "supp" && <Suppliers />}
    </div>
  );
}

function Quotes() {
  const qc = useQueryClient();
  const [st, setSt] = useState("");
  const { data = [] } = useQuery({
    queryKey: ["admin-quotes"],
    queryFn: async () => (await sb.from("equipment_quote_requests").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  const save = async (id: string, patch: any) => {
    const { error } = await sb.from("equipment_quote_requests").update(patch).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Demande mise à jour"); qc.invalidateQueries({ queryKey: ["admin-quotes"] });
  };
  const list = data.filter((q: any) => !st || q.status === st);
  return (
    <div className="space-y-3">
      <select className={sel + " max-w-xs"} value={st} onChange={(e) => setSt(e.target.value)}>
        <option value="">Tous statuts ({data.length})</option>
        {Object.entries(QUOTE_STATUS).map(([k, v]) => <option key={k} value={k}>{v} ({data.filter((q: any) => q.status === k).length})</option>)}
      </select>
      {list.length === 0 && <p className="text-muted-foreground">Aucune demande.</p>}
      {list.map((q: any) => <QuoteRow key={q.id} q={q} save={save} />)}
    </div>
  );
}

function QuoteRow({ q, save }: any) {
  const [resp, setResp] = useState(q.admin_response ?? "");
  const [price, setPrice] = useState(q.quoted_price_cfa ?? "");
  const [status, setStatus] = useState(q.status);
  return (
    <Card className="p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{q.equipment_name} × {q.quantity}</span>
        <Badge variant="outline">{QUOTE_STATUS[q.status]}</Badge>
        <span className="ml-auto text-muted-foreground">{dateShort(q.created_at)}</span>
      </div>
      <p className="mt-1">{q.contact_name}{q.org_name ? ` — ${q.org_name}` : ""} · {q.contact_phone}{q.contact_email ? ` · ${q.contact_email}` : ""}</p>
      <p className="text-muted-foreground">
        {q.region}{q.city ? `, ${q.city}` : ""} · {q.filiere}{q.capacity ? ` · Capacité : ${q.capacity}` : ""}{q.budget_cfa ? ` · Budget : ${fcfa(q.budget_cfa)}` : ""}
        {q.needs_installation ? " · Installation" : ""}{q.needs_training ? " · Formation" : ""}{q.needs_delivery ? " · Livraison" : ""}
      </p>
      {q.notes && <p className="mt-1 italic">« {q.notes} »</p>}
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_160px_180px_auto]">
        <Textarea rows={2} placeholder="Réponse / détails du devis" value={resp} onChange={(e) => setResp(e.target.value)} />
        <Input type="number" placeholder="Prix devis FCFA" value={price} onChange={(e) => setPrice(e.target.value)} />
        <select className={sel} value={status} onChange={(e) => setStatus(e.target.value)}>
          {Object.entries(QUOTE_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <Button onClick={() => save(q.id, { admin_response: resp || null, quoted_price_cfa: price ? +price : null, status })}>Enregistrer</Button>
      </div>
    </Card>
  );
}

const emptyEquip = {
  name: "", generic_name: "", category: "production", filiere: "", need_type: "production", description: "", usage: "", products: "",
  capacity: "", power: "", power_source: "", voltage: "", dimensions: "", weight: "", price_cfa: "", availability: "sur_commande",
  lead_time: "", origin: "Chine", warranty: "", spare_parts: "", delivery_info: "", images: "", supplier_id: "", status: "brouillon", featured: false,
};

function Equipments() {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<any>(null);
  const [q, setQ] = useState("");
  const { data = [] } = useQuery({ queryKey: ["admin-equip"], queryFn: async () => (await sb.from("equipment").select("*").order("created_at", { ascending: false })).data ?? [] });
  const { data: supps = [] } = useQuery({ queryKey: ["admin-supp"], queryFn: async () => (await sb.from("equipment_suppliers").select("*").order("name")).data ?? [] });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin-equip"] }); qc.invalidateQueries({ queryKey: ["equipment"] }); };

  const save = async () => {
    if (!edit.name.trim()) return toast.error("Nom obligatoire");
    const row: any = { ...edit };
    delete row.id; delete row.created_at; delete row.updated_at;
    row.products = String(edit.products || "").split(",").map((s: string) => s.trim()).filter(Boolean);
    row.images = String(edit.images || "").split(/\n|,/).map((s: string) => s.trim()).filter(Boolean);
    row.price_cfa = edit.price_cfa === "" || edit.price_cfa == null ? null : +edit.price_cfa;
    row.supplier_id = edit.supplier_id || null;
    for (const k of Object.keys(row)) if (row[k] === "") row[k] = null;
    const r = edit.id ? await sb.from("equipment").update(row).eq("id", edit.id) : await sb.from("equipment").insert(row);
    if (r.error) return toast.error(r.error.message);
    toast.success("Équipement enregistré"); setEdit(null); refresh();
  };
  const del = async (id: string) => {
    if (!confirm("Supprimer définitivement cet équipement ?")) return;
    const { error } = await sb.from("equipment").delete().eq("id", id);
    if (error) return toast.error(error.message); refresh();
  };
  const quick = async (id: string, patch: any) => { const { error } = await sb.from("equipment").update(patch).eq("id", id); if (error) toast.error(error.message); refresh(); };

  const [uploading, setUploading] = useState(false);
  const [noPhoto, setNoPhoto] = useState(false);
  const uploadMany = async (files: FileList | null) => {
    setUploading(true);
    for (const f of Array.from(files ?? [])) {
      const url = await uploadEquipImage(f);
      if (url) setEdit((p: any) => ({ ...p, images: [p.images, url].filter(Boolean).join("\n") }));
    }
    setUploading(false);
  };

  if (edit) {
    const F = (k: string, t: string, type = "text") => (
      <label className="text-sm"><span className="mb-1 block font-medium">{t}</span>
        <Input type={type} value={edit[k] ?? ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></label>);
    return (
      <Card className="grid gap-3 p-5 sm:grid-cols-3">
        <h2 className="font-display text-xl font-bold sm:col-span-3">{edit.id ? "Modifier" : "Ajouter"} un équipement</h2>
        {F("name", "Nom commercial *")}{F("generic_name", "Nom générique")}
        <label className="text-sm"><span className="mb-1 block font-medium">Catégorie</span>
          <select className={sel} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
            {EQUIP_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
        {F("filiere", "Filière principale")}
        <label className="text-sm"><span className="mb-1 block font-medium">Type de besoin</span>
          <select className={sel} value={edit.need_type ?? ""} onChange={(e) => setEdit({ ...edit, need_type: e.target.value })}>
            {NEED_TYPES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
        {F("products", "Produits concernés (séparés par virgule)")}
        <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Description</span>
          <Textarea value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></label>
        {F("usage", "Utilisation / besoin concret")}{F("capacity", "Capacité")}{F("power", "Puissance")}
        {F("power_source", "Alimentation")}{F("voltage", "Voltage")}{F("dimensions", "Dimensions")}
        {F("weight", "Poids")}{F("price_cfa", "Prix indicatif (FCFA)", "number")}
        <label className="text-sm"><span className="mb-1 block font-medium">Disponibilité</span>
          <select className={sel} value={edit.availability ?? ""} onChange={(e) => setEdit({ ...edit, availability: e.target.value })}>
            {Object.entries(AVAILABILITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        {F("lead_time", "Délai estimatif")}{F("origin", "Origine")}{F("warranty", "Garantie")}
        {F("spare_parts", "Pièces de rechange")}{F("delivery_info", "Livraison")}
        <label className="text-sm"><span className="mb-1 block font-medium">Fournisseur</span>
          <select className={sel} value={edit.supplier_id ?? ""} onChange={(e) => setEdit({ ...edit, supplier_id: e.target.value })}>
            <option value="">—</option>{supps.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="text-sm"><span className="mb-1 block font-medium">Statut</span>
          <select className={sel} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
            {Object.entries(EQUIP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!edit.featured} onChange={(e) => setEdit({ ...edit, featured: e.target.checked })} />Mis en avant</label>
        <div className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Photos</span>
          <div className="flex flex-wrap gap-2">
            {String(edit.images || "").split("\n").filter(Boolean).map((u: string, i: number) => (
              <div key={u + i} className="relative h-24 w-24 rounded border bg-muted">
                <img src={u} alt="" className="h-full w-full object-contain" />
                {i === 0 && <span className="absolute left-1 top-1 rounded bg-primary px-1 text-[10px] text-primary-foreground">Principale</span>}
                <button type="button" className="absolute right-1 top-1 rounded bg-destructive px-1 text-xs text-destructive-foreground"
                  onClick={() => setEdit((p: any) => ({ ...p, images: String(p.images).split("\n").filter((x: string, j: number) => x && j !== i).join("\n") }))}>✕</button>
                {i > 0 && <button type="button" className="absolute bottom-1 left-1 rounded bg-background px-1 text-[10px]"
                  onClick={() => setEdit((p: any) => { const a = String(p.images).split("\n").filter(Boolean); const [x] = a.splice(i, 1); return { ...p, images: [x, ...a].join("\n") }; })}>★ Principale</button>}
              </div>))}
            <label className="grid h-24 w-24 cursor-pointer place-items-center rounded border border-dashed text-xs text-muted-foreground hover:bg-muted">
              {uploading ? "Envoi…" : "+ Ajouter"}
              <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => uploadMany(e.target.files)} /></label>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">JPG/PNG, 5 Mo max par photo. La première photo est la photo principale.</p></div>
        <div className="flex justify-end gap-2 sm:col-span-3">
          <Button variant="outline" onClick={() => setEdit(null)}>Annuler</Button><Button onClick={save}>Enregistrer</Button>
        </div>
      </Card>
    );
  }
  const missing = data.filter((e: any) => !e.images?.length).length;
  const list = data.filter((e: any) => (!q || e.name.toLowerCase().includes(q.toLowerCase())) && (!noPhoto || !e.images?.length));
  const quickPhoto = async (e: any, files: FileList | null) => {
    const urls: string[] = [];
    for (const f of Array.from(files ?? [])) { const u = await uploadEquipImage(f); if (u) urls.push(u); }
    if (urls.length) { await quick(e.id, { images: [...(e.images ?? []), ...urls] }); toast.success("Photo ajoutée"); }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2"><Input className="max-w-sm" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button variant={noPhoto ? "default" : "outline"} onClick={() => setNoPhoto(!noPhoto)}>Sans photo ({missing})</Button>
        <Button onClick={() => setEdit({ ...emptyEquip })}>+ Ajouter un équipement</Button></div>
      <Card className="divide-y">
        {list.map((e: any) => (
          <div key={e.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
            {e.images?.[0] ? <img src={e.images[0]} alt="" className="h-10 w-10 rounded object-contain" /> : <div className="grid h-10 w-10 place-items-center rounded bg-muted text-xs">⚙️</div>}
            <label className="cursor-pointer rounded border px-2 py-1 text-xs hover:bg-muted">📷 Photo
              <input type="file" accept="image/*" multiple className="hidden" onChange={(ev) => quickPhoto(e, ev.target.files)} /></label>
            <div className="min-w-0 flex-1"><p className="font-medium">{e.name} {e.featured && "★"}</p>
              <p className="text-xs text-muted-foreground">{catLabel(e.category)} · {e.price_cfa ? fcfa(e.price_cfa) : "Prix sur devis"}</p></div>
            <select className="h-8 rounded border px-2 text-xs" value={e.status} onChange={(ev) => quick(e.id, { status: ev.target.value })}>
              {Object.entries(EQUIP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <Button size="sm" variant="outline" onClick={() => quick(e.id, { featured: !e.featured })}>{e.featured ? "Retirer avant" : "Mettre en avant"}</Button>
            <Button size="sm" variant="outline" onClick={() => setEdit({ ...emptyEquip, ...e, products: (e.products ?? []).join(", "), images: (e.images ?? []).join("\n"), price_cfa: e.price_cfa ?? "" })}>Modifier</Button>
            <Button size="sm" variant="destructive" onClick={() => del(e.id)}>Supprimer</Button>
          </div>
        ))}
      </Card>
    </div>
  );
}

const emptySupp = { name: "", country: "Chine", city: "", contact_email: "", phone: "", website: "", categories: [] as string[], logo_url: "", commercial_info: "", sale_conditions: "", lead_time: "", warranty: "", spare_parts: "", status: "a_verifier" };

function Suppliers() {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<any>(null);
  const { data = [] } = useQuery({ queryKey: ["admin-supp"], queryFn: async () => (await sb.from("equipment_suppliers").select("*").order("name")).data ?? [] });
  const save = async () => {
    if (!edit.name.trim()) return toast.error("Nom obligatoire");
    const row: any = { ...edit }; delete row.id; delete row.created_at;
    for (const k of Object.keys(row)) if (row[k] === "") row[k] = null;
    const r = edit.id ? await sb.from("equipment_suppliers").update(row).eq("id", edit.id) : await sb.from("equipment_suppliers").insert(row);
    if (r.error) return toast.error(r.error.message);
    toast.success("Fournisseur enregistré"); setEdit(null); qc.invalidateQueries({ queryKey: ["admin-supp"] });
  };
  if (edit) {
    const F = (k: string, t: string) => (<label className="text-sm"><span className="mb-1 block font-medium">{t}</span>
      <Input value={edit[k] ?? ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></label>);
    return (
      <Card className="grid gap-3 p-5 sm:grid-cols-3">
        <h2 className="font-display text-xl font-bold sm:col-span-3">Fiche fournisseur</h2>
        {F("name", "Nom *")}{F("country", "Pays")}{F("city", "Ville")}{F("contact_email", "E-mail")}{F("phone", "Téléphone")}{F("website", "Site web")}
        {F("logo_url", "Logo (URL)")}{F("lead_time", "Délais indicatifs")}{F("warranty", "Garantie")}{F("spare_parts", "Pièces de rechange")}
        <label className="text-sm"><span className="mb-1 block font-medium">Statut</span>
          <select className={sel} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
            {Object.entries(SUPPLIER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <div className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Catégories proposées</span>
          <div className="flex flex-wrap gap-3">{EQUIP_CATEGORIES.map((c) => (
            <label key={c.id} className="flex items-center gap-1"><input type="checkbox" checked={edit.categories?.includes(c.id)}
              onChange={(e) => setEdit({ ...edit, categories: e.target.checked ? [...(edit.categories ?? []), c.id] : edit.categories.filter((x: string) => x !== c.id) })} />{c.label}</label>))}</div></div>
        <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Informations commerciales</span><Textarea value={edit.commercial_info ?? ""} onChange={(e) => setEdit({ ...edit, commercial_info: e.target.value })} /></label>
        <label className="text-sm sm:col-span-3"><span className="mb-1 block font-medium">Conditions de vente</span><Textarea value={edit.sale_conditions ?? ""} onChange={(e) => setEdit({ ...edit, sale_conditions: e.target.value })} /></label>
        <div className="flex justify-end gap-2 sm:col-span-3"><Button variant="outline" onClick={() => setEdit(null)}>Annuler</Button><Button onClick={save}>Enregistrer</Button></div>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      <Button onClick={() => setEdit({ ...emptySupp })}>+ Ajouter un fournisseur</Button>
      {data.length === 0 && <p className="text-muted-foreground">Aucun fournisseur enregistré.</p>}
      <Card className="divide-y">{data.map((s: any) => (
        <div key={s.id} className="flex items-center gap-3 p-3 text-sm">
          <div className="flex-1"><p className="font-medium">{s.name}</p><p className="text-xs text-muted-foreground">{[s.city, s.country].filter(Boolean).join(", ")} · {(s.categories ?? []).map(catLabel).join(", ")}</p></div>
          <Badge variant="outline">{SUPPLIER_STATUS[s.status]}</Badge>
          <Button size="sm" variant="outline" onClick={() => setEdit({ ...emptySupp, ...s })}>Modifier</Button>
        </div>))}</Card>
    </div>
  );
}

/** Upload to the private equipment-images bucket; returns a long-lived signed URL (public buckets are blocked). */
async function uploadEquipImage(file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) { toast.error(`${file.name} n'est pas une image`); return null; }
  if (file.size > 5 * 1024 * 1024) { toast.error(`${file.name} dépasse 5 Mo`); return null; }
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${file.name.replace(/[^a-zA-Z0-9.]/g, "_")}`;
  const { error } = await supabase.storage.from("equipment-images").upload(path, file, { contentType: file.type });
  if (error) { toast.error("Téléversement impossible : " + error.message); return null; }
  const { data, error: e2 } = await supabase.storage.from("equipment-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 10);
  if (e2 || !data) { toast.error("Lien de la photo indisponible"); return null; }
  return data.signedUrl;
}
