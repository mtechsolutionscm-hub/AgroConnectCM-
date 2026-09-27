import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Send, Mail, Upload, Loader2 } from "lucide-react";
import { parseSheetFile } from "@/lib/spreadsheet";
import {
  previewAudience, sendTestEmail, createCampaign, sendCampaignBatch, importContacts, smtpStatus, type Audience,
} from "@/lib/marketing.functions";

const MODULES = [
  { key: "none", label: "Libre (sans élément)" },
  { key: "listings", label: "Produit / annonce" },
  { key: "jobs", label: "Offre d'emploi" },
  { key: "training_modules", label: "Formation" },
  { key: "climate_alerts", label: "Alerte climat" },
  { key: "cooperatives", label: "Coopérative" },
] as const;

const ROLES = [
  ["farmer", "Agriculteurs"], ["customer", "Acheteurs"], ["cooperative", "Coopératives"],
  ["transformer", "Transformateurs"], ["transporter", "Transporteurs"], ["institution", "Institutions"], ["admin", "Admins"],
] as const;

type Item = { id: string; label: string; heading: string; body: string; image: string | null; link: string };

async function loadItems(mod: string): Promise<Item[]> {
  const sb = supabase as any;
  if (mod === "listings") {
    const { data } = await sb.from("listings").select("id,title,description,price_cfa,unit,region,image_url").eq("is_active", true).order("created_at", { ascending: false }).limit(100);
    return (data ?? []).map((r: any) => ({ id: r.id, label: r.title, heading: r.title, body: `${r.description ?? ""}\n\nPrix : ${r.price_cfa} FCFA / ${r.unit}${r.region ? ` · ${r.region}` : ""}`.trim(), image: r.image_url, link: `/listings/${r.id}` }));
  }
  if (mod === "jobs") {
    const { data } = await sb.from("jobs").select("id,title,description,location").order("created_at", { ascending: false }).limit(100);
    return (data ?? []).map((r: any) => ({ id: r.id, label: r.title, heading: `Offre d'emploi : ${r.title}`, body: `${r.description ?? ""}${r.location ? `\n\nLieu : ${r.location}` : ""}`.trim(), image: null, link: "/jobs" }));
  }
  if (mod === "training_modules") {
    const { data } = await sb.from("training_modules").select("id,title,description").eq("is_published", true).order("created_at", { ascending: false }).limit(100);
    return (data ?? []).map((r: any) => ({ id: r.id, label: r.title, heading: `Formation : ${r.title}`, body: r.description ?? "", image: null, link: "/trainings" }));
  }
  if (mod === "climate_alerts") {
    const { data } = await sb.from("climate_alerts").select("id,title,message,region").order("created_at", { ascending: false }).limit(100);
    return (data ?? []).map((r: any) => ({ id: r.id, label: `${r.region} — ${r.title}`, heading: `Alerte climat (${r.region}) : ${r.title}`, body: r.message, image: null, link: "/alerts" }));
  }
  if (mod === "cooperatives") {
    const { data } = await sb.from("cooperatives").select("id,name,description,region,logo_url").order("created_at", { ascending: false }).limit(100);
    return (data ?? []).map((r: any) => ({ id: r.id, label: r.name, heading: `Découvrez la coopérative ${r.name}`, body: `${r.description ?? ""}${r.region ? `\n\nRégion : ${r.region}` : ""}`.trim(), image: r.logo_url, link: `/cooperatives/${r.id}` }));
  }
  return [];
}

export function AdminMarketing() {
  const qc = useQueryClient();
  const fPreview = useServerFn(previewAudience);
  const fTest = useServerFn(sendTestEmail);
  const fCreate = useServerFn(createCampaign);
  const fBatch = useServerFn(sendCampaignBatch);
  const fImport = useServerFn(importContacts);
  const fStatus = useServerFn(smtpStatus);

  const [mod, setMod] = useState<string>("none");
  const [itemId, setItemId] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [heading, setHeading] = useState("");
  const [body, setBody] = useState("");
  const [image, setImage] = useState("");
  const [link, setLink] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [sendPush, setSendPush] = useState(true);
  const [aud, setAud] = useState<Audience>({ all_users: true, roles: [], regions: [], include_institutions: false, contacts: true, emails: [] });
  const [pasted, setPasted] = useState("");
  const [count, setCount] = useState<{ total: number; emails: number; accounts: number } | null>(null);
  const [testTo, setTestTo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ sent: number; failed: number; pushed: number; total: number } | null>(null);
  const stopRef = useRef(false);

  const status = useQuery({ queryKey: ["smtp-status"], queryFn: () => fStatus() });
  const items = useQuery({ queryKey: ["mk-items", mod], queryFn: () => loadItems(mod), enabled: mod !== "none" });
  const regions = useQuery({ queryKey: ["geo-regions"], queryFn: async () => (await (supabase as any).from("geo_regions").select("code,name").order("name")).data ?? [] });
  const contactsCount = useQuery({ queryKey: ["mk-contacts-count"], queryFn: async () => (await (supabase as any).from("marketing_contacts").select("email", { count: "exact", head: true })).count ?? 0 });
  const history = useQuery({ queryKey: ["mk-history"], queryFn: async () => (await (supabase as any).from("marketing_campaigns").select("id,subject,status,total,sent,failed,pushed,last_error,created_at,send_email,send_push").order("created_at", { ascending: false }).limit(30)).data ?? [] });

  const fullAudience = (): Audience => ({ ...aud, emails: pasted.split(/[\s,;]+/).filter(Boolean) });

  useEffect(() => { setCount(null); }, [aud, pasted]);

  const pickItem = (id: string) => {
    setItemId(id);
    const it = items.data?.find((x) => x.id === id);
    if (!it) return;
    setHeading(it.heading); setSubject(it.heading.slice(0, 120)); setBody(it.body); setImage(it.image ?? ""); setLink(it.link);
  };

  const toggle = (k: "roles" | "regions", v: string) =>
    setAud((a) => ({ ...a, [k]: a[k].includes(v) ? a[k].filter((x) => x !== v) : [...a[k], v] }));

  const content = () => ({ subject, heading, body, image_url: image.trim() || null, link: link.trim() || null });
  const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Erreur");

  const doPreview = async () => {
    setBusy("preview");
    try { setCount(await fPreview({ data: fullAudience() })); } catch (e) { err(e); } finally { setBusy(null); }
  };
  const doTest = async () => {
    if (!testTo) return toast.error("Saisissez votre email de test");
    setBusy("test");
    try { await fTest({ data: { ...content(), to: testTo } }); toast.success("Email de test envoyé"); } catch (e) { err(e); } finally { setBusy(null); }
  };
  const runBatches = async (id: string) => {
    stopRef.current = false;
    let failuresInRow = 0;
    while (!stopRef.current) {
      try {
        const r = await fBatch({ data: { id } });
        setProgress({ sent: r.sent, failed: r.failed, pushed: r.pushed, total: r.total });
        failuresInRow = 0;
        if (r.done) break;
        await new Promise((res) => setTimeout(res, 1500)); // throttle for Hostinger limits
      } catch (e) {
        failuresInRow++;
        if (failuresInRow >= 3) { err(e); break; }
        await new Promise((res) => setTimeout(res, 4000));
      }
    }
    qc.invalidateQueries({ queryKey: ["mk-history"] });
  };
  const doSend = async () => {
    if (!heading || !body || !subject) return toast.error("Titre, objet et message requis");
    if (!confirm("Envoyer cette campagne maintenant ?")) return;
    setBusy("send"); setProgress(null);
    try {
      const c = await fCreate({ data: { ...content(), audience: fullAudience(), source_module: mod === "none" ? null : mod, source_id: itemId || null, send_email: sendEmail, send_push: sendPush } });
      setProgress({ sent: 0, failed: 0, pushed: 0, total: c.total });
      await runBatches(c.id);
      toast.success("Campagne terminée");
    } catch (e) { err(e); } finally { setBusy(null); }
  };
  const onImport = async (f: File | undefined) => {
    if (!f) return;
    setBusy("import");
    try {
      const rows = await parseSheetFile(f);
      const mapped = rows.map((r: any) => {
        const key = Object.keys(r).find((k) => /mail/i.test(k)) ?? Object.keys(r)[0];
        const nameKey = Object.keys(r).find((k) => /nom|name/i.test(k));
        return { email: String(r[key!] ?? ""), name: nameKey ? String(r[nameKey] ?? "") : null };
      });
      const res = await fImport({ data: { rows: mapped, tag: f.name } });
      toast.success(`${res.imported} contacts importés`);
      qc.invalidateQueries({ queryKey: ["mk-contacts-count"] });
    } catch (e) { err(e); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <Mail className="h-5 w-5 text-primary" />
        {status.data?.configured
          ? <p className="text-sm">Envoi depuis <b>{status.data.from}</b> (Hostinger).</p>
          : <p className="text-sm text-destructive">Email Hostinger non configuré : les notifications fonctionnent, les emails seront en échec.</p>}
        <span className="ml-auto text-xs text-muted-foreground">Les emails partent uniquement depuis le site publié.</span>
      </Card>

      <Card className="p-5 space-y-4">
        <p className="font-display text-lg font-bold">1. Contenu</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Module source</Label>
            <Select value={mod} onValueChange={(v) => { setMod(v); setItemId(""); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{MODULES.map((m) => <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {mod !== "none" && (
            <div>
              <Label>Élément</Label>
              <Select value={itemId} onValueChange={pickItem}>
                <SelectTrigger><SelectValue placeholder={items.isLoading ? "Chargement…" : "Choisir"} /></SelectTrigger>
                <SelectContent>{(items.data ?? []).map((i) => <SelectItem key={i.id} value={i.id}>{i.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Objet de l'email</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} /></div>
          <div><Label>Titre</Label><Input value={heading} onChange={(e) => setHeading(e.target.value)} maxLength={200} /></div>
        </div>
        <div><Label>Message</Label><Textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Image (lien https, optionnel)</Label><Input value={image} onChange={(e) => setImage(e.target.value)} /></div>
          <div><Label>Lien (ex. /listings/…)</Label><Input value={link} onChange={(e) => setLink(e.target.value)} /></div>
        </div>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm"><Switch checked={sendEmail} onCheckedChange={setSendEmail} />Email</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={sendPush} onCheckedChange={setSendPush} />Notification push</label>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <p className="font-display text-lg font-bold">2. Destinataires</p>
        <label className="flex items-center gap-2 text-sm"><Switch checked={aud.all_users} onCheckedChange={(v) => setAud({ ...aud, all_users: v })} />Tous les utilisateurs inscrits</label>
        <div>
          <Label>Filtrer par rôle</Label>
          <div className="mt-1 flex flex-wrap gap-2">{ROLES.map(([k, l]) => (
            <Button key={k} type="button" size="sm" variant={aud.roles.includes(k) ? "default" : "outline"} onClick={() => toggle("roles", k)}>{l}</Button>
          ))}</div>
        </div>
        <div>
          <Label>Filtrer par région</Label>
          <div className="mt-1 flex flex-wrap gap-2">{(regions.data ?? []).map((r: any) => (
            <Button key={r.code} type="button" size="sm" variant={aud.regions.includes(r.code) ? "default" : "outline"} onClick={() => toggle("regions", r.code)}>{r.name}</Button>
          ))}</div>
        </div>
        <label className="flex items-center gap-2 text-sm"><Switch checked={aud.include_institutions} onCheckedChange={(v) => setAud({ ...aud, include_institutions: v })} />Inclure les institutions</label>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm"><Switch checked={aud.contacts} onCheckedChange={(v) => setAud({ ...aud, contacts: v })} />Liste de contacts importés ({contactsCount.data ?? 0})</label>
          <Button asChild size="sm" variant="outline" disabled={busy === "import"}>
            <label className="cursor-pointer gap-2">{busy === "import" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Importer CSV / Excel
              <input type="file" hidden accept=".csv,.xlsx,.xls" onChange={(e) => { onImport(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </Button>
        </div>
        <div><Label>Emails supplémentaires (séparés par virgule ou retour à la ligne)</Label><Textarea rows={3} value={pasted} onChange={(e) => setPasted(e.target.value)} /></div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={doPreview} disabled={!!busy}>{busy === "preview" && <Loader2 className="h-4 w-4 animate-spin" />}Compter les destinataires</Button>
          {count && <p className="text-sm">{count.total} destinataires · {count.emails} emails · {count.accounts} comptes (push)</p>}
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <p className="font-display text-lg font-bold">3. Envoi</p>
        <div className="flex flex-wrap gap-2">
          <Input className="max-w-xs" type="email" placeholder="votre@email.com" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
          <Button variant="outline" onClick={doTest} disabled={!!busy}>{busy === "test" && <Loader2 className="h-4 w-4 animate-spin" />}Envoyer un test</Button>
          <Button onClick={doSend} disabled={!!busy} className="gap-2">{busy === "send" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Envoyer la campagne</Button>
          {busy === "send" && <Button variant="ghost" onClick={() => { stopRef.current = true; }}>Pause</Button>}
        </div>
        {progress && (
          <p className="text-sm">Progression : {progress.sent + progress.failed}/{progress.total} emails traités ({progress.failed} échecs) · {progress.pushed} notifications</p>
        )}
      </Card>

      <Card className="p-5">
        <p className="font-display text-lg font-bold mb-3">Historique</p>
        <div className="space-y-2">
          {(history.data ?? []).map((h: any) => (
            <div key={h.id} className="flex flex-wrap items-center gap-2 border-b py-2 text-sm">
              <span className="font-medium">{h.subject}</span>
              <Badge variant={h.status === "done" ? "default" : "secondary"}>{h.status === "done" ? "terminé" : "en cours"}</Badge>
              <span className="text-muted-foreground">{h.sent} envoyés · {h.failed} échecs · {h.pushed} push / {h.total}</span>
              <span className="text-muted-foreground ml-auto">{new Date(h.created_at).toLocaleString("fr-FR")}</span>
              {h.status !== "done" && <Button size="sm" variant="outline" disabled={!!busy} onClick={async () => { setBusy("send"); await runBatches(h.id); setBusy(null); }}>Reprendre</Button>}
              {h.last_error && <p className="w-full text-xs text-destructive">{h.last_error}</p>}
            </div>
          ))}
          {!history.data?.length && <p className="text-sm text-muted-foreground">Aucune campagne.</p>}
        </div>
      </Card>
    </div>
  );
}
