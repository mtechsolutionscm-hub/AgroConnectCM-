import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fcfa, dateShort } from "@/lib/format";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { signDelivery, upsertMyDeliveryAgency, chargeCodOrderMomo, claimDelivery } from "@/lib/checkout.functions";
import { Truck, Building2, CheckCircle2, Radio, Smartphone } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAgentTracker } from "@/hooks/use-agent-tracker";
import { LiveDeliveryMap } from "@/components/live-delivery-map";

import { RoleGuard } from "@/components/role-guard";

export const Route = createFileRoute("/deliveries")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Livraisons — AgroConnect" }] }),
  component: () => <RoleGuard allow={["transporter", "admin"]}><DeliveriesPage /></RoleGuard>,
});

function DeliveriesPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const signFn = useServerFn(signDelivery);
  const upsertFn = useServerFn(upsertMyDeliveryAgency);
  const chargeCodFn = useServerFn(chargeCodOrderMomo);
  const claimFn = useServerFn(claimDelivery);

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: isAdmin } = useQuery({
    queryKey: ["is-admin", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("user_roles")
        .select("user_id").eq("user_id", user!.id).eq("role", "admin").maybeSingle();
      return !!data;
    },
  });

  const { data: agency, refetch: refetchAgency } = useQuery({
    queryKey: ["my-agency", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("delivery_agencies")
        .select("*").eq("owner_id", user!.id).maybeSingle();
      return data;
    },
  });

  const buildOrdersQuery = () => supabase.from("orders")
    .select(`
      id, created_at, status, delivery_address, total_cfa, delivery_fee_fcfa,
      total_weight_kg,
      payment_method, delivery_agency_id, notes, buyer_id, seller_id,
      order_signatures(role),
      order_items(id, quantity, unit_price_cfa, title_snapshot)
    `)
    .in("status", ["paid","shipped","delivered_by_agent"])
    .order("created_at", { ascending: false });

  async function attachProfiles(rows: any[]) {
    const ids = Array.from(new Set(rows.flatMap((o: any) => [o.buyer_id, o.seller_id]).filter(Boolean))) as string[];
    const map = new Map<string, { full_name: string | null; phone: string | null }>();
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id, full_name, phone").in("id", ids);
      (profs ?? []).forEach((p: any) => map.set(p.id, { full_name: p.full_name, phone: p.phone }));
    }
    return rows.map((o: any) => ({
      ...o,
      buyer: o.buyer_id ? map.get(o.buyer_id) ?? null : null,
      seller: o.seller_id ? map.get(o.seller_id) ?? null : null,
    }));
  }

  // My assigned deliveries (or all when admin)
  const { data: orders = [] } = useQuery({
    queryKey: ["agent-orders", agency?.id, isAdmin],
    enabled: !!user,
    refetchInterval: 8000,
    queryFn: async () => {
      let q = buildOrdersQuery();
      if (!isAdmin && agency) q = q.eq("delivery_agency_id", agency.id);
      const { data } = await q;
      return attachProfiles(data ?? []);
    },
  });

  // Unclaimed queue — any active transporter can pick these up.
  const { data: unclaimedOrders = [] } = useQuery({
    queryKey: ["unclaimed-orders"],
    enabled: !!user && (!!agency || !!isAdmin),
    refetchInterval: 8000,
    queryFn: async () => {
      const { data } = await buildOrdersQuery().is("delivery_agency_id", null).eq("fulfillment_mode", "delivery");
      return attachProfiles(data ?? []);
    },
  });

  const [signOrderId, setSignOrderId] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofLink, setProofLink] = useState("");
  const [proofUploading, setProofUploading] = useState(false);
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const trackStatus = useAgentTracker(trackingOrderId, !!trackingOrderId);

  // Auto-enable tracking as soon as an assigned order is paid/shipped.
  useEffect(() => {
    if (trackingOrderId) return;
    const auto = (orders as any[]).find((o) =>
      o.delivery_agency_id === agency?.id &&
      (o.status === "paid" || o.status === "shipped") &&
      !(o.order_signatures ?? []).some((s: any) => s.role === "agent"),
    );
    if (auto) setTrackingOrderId(auto.id);
  }, [orders, agency?.id, trackingOrderId]);

  const sig = useMutation({
    mutationFn: async () => {
      let proof_url: string | undefined = proofLink.trim() || undefined;
      if (proofFile && signOrderId) {
        setProofUploading(true);
        const ext = proofFile.name.split(".").pop()?.toLowerCase() || "bin";
        const path = `${signOrderId}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("delivery-proofs").upload(path, proofFile, { upsert: false, contentType: proofFile.type || undefined });
        setProofUploading(false);
        if (upErr) throw new Error("Envoi de la preuve : " + upErr.message);
        proof_url = path; // storage path, resolved to signed URL at display
      }
      return signFn({ data: { order_id: signOrderId!, role: "agent", pin, proof_url } });
    },
    onSuccess: () => {
      toast.success("Livraison confirmée. En attente de la confirmation client.");
      setSignOrderId(null); setPin(""); setProofFile(null); setProofLink("");
      qc.invalidateQueries({ queryKey: ["agent-orders"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [codOrder, setCodOrder] = useState<{ id: string; total: number } | null>(null);
  const [codChannel, setCodChannel] = useState<"cm.mtn" | "cm.orange">("cm.mtn");
  const [codPhone, setCodPhone] = useState("");
  const codMut = useMutation({
    mutationFn: async () => chargeCodFn({ data: {
      order_id: codOrder!.id, momo_channel: codChannel, momo_phone: codPhone,
    }}),
    onSuccess: () => {
      toast.success("Demande Mobile Money envoyée au client. Confirmation en cours…");
      setCodOrder(null); setCodPhone("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const claimMut = useMutation({
    mutationFn: async (order_id: string) => claimFn({ data: { order_id } }),
    onSuccess: () => {
      toast.success("Commande prise en charge — elle apparaît dans « Mes livraisons ».");
      qc.invalidateQueries({ queryKey: ["unclaimed-orders"] });
      qc.invalidateQueries({ queryKey: ["agent-orders"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!user) return null;

  return (
    <div className="container-app py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">
            {isAdmin && !agency ? "Livraisons (mode admin)" : agency ? "Mes livraisons" : "Livraisons disponibles"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {agency
              ? <>{agency.name} · Frais de base : {fcfa(agency.base_fee_fcfa)}</>
              : "Toutes les commandes actives de la plateforme. Créez votre agence pour être assigné officiellement."}
          </p>
        </div>
        {agency && (
          <Badge className={agency.is_active ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700"}>
            {agency.is_active ? "Active" : "En attente d'activation admin"}
          </Badge>
        )}
      </header>

      {!agency && !isAdmin && (
        <Card className="mb-6 border-primary/30 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-primary">Vous n'avez pas encore d'agence</p>
              <p className="text-sm text-muted-foreground">Créez votre agence pour recevoir les affectations et signer les livraisons.</p>
            </div>
            <AgencyInlineCreate upsertFn={upsertFn} onSaved={() => refetchAgency()} />
          </div>
        </Card>
      )}

      {agency && !agency.is_active && !isAdmin && (
        <Card className="mb-6 border-amber-500/30 bg-amber-50/50 p-4 text-sm">
          Votre agence est en attente d'activation par un administrateur.
          Une fois activée, elle apparaîtra dans la liste des agences que les acheteurs peuvent choisir.
        </Card>
      )}

      {(agency?.is_active || isAdmin) && unclaimedOrders.length > 0 && (
        <Card className="mb-6 border-primary/30 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <Truck className="h-5 w-5 text-primary" />
                À prendre en charge ({unclaimedOrders.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                Commandes payées sans transporteur assigné. Le premier à confirmer récupère la livraison et ses frais.
              </p>
            </div>
          </div>
          <ul className="divide-y">
            {unclaimedOrders.map((o: any) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    <Link to="/orders/$id" params={{ id: o.id }} className="hover:underline">
                      #{o.id.slice(0, 8)}
                    </Link>
                    {o.payment_method === "cod" && (
                      <Badge className="ml-2 bg-amber-500/15 text-amber-700">COD</Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {dateShort(o.created_at)} · {o.delivery_address || "—"}
                  </p>
                  <p className="text-xs">
                    Poids : {Number(o.total_weight_kg ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg
                    {" · "}Vendeur : {o.seller?.full_name ?? "—"}
                    {o.seller?.phone && <> · <a href={`tel:${o.seller.phone}`} className="text-primary hover:underline">{o.seller.phone}</a></>}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Frais livraison</p>
                  <p className="font-display text-lg font-bold text-primary">{fcfa(o.delivery_fee_fcfa)}</p>
                </div>
                <Button size="sm"
                  onClick={() => claimMut.mutate(o.id)}
                  disabled={claimMut.isPending || !agency?.is_active}>
                  <Truck className="mr-1 h-3.5 w-3.5" />
                  {claimMut.isPending ? "…" : "Prendre en charge"}
                </Button>
              </li>
            ))}
          </ul>
          {!agency?.is_active && !isAdmin && (
            <p className="mt-2 text-xs text-amber-700">
              Votre agence doit être activée par un administrateur avant de pouvoir accepter des livraisons.
            </p>
          )}
        </Card>
      )}

      {orders.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          {unclaimedOrders.length === 0
            ? "Aucune livraison en cours."
            : "Aucune commande ne vous est assignée. Prenez-en une ci-dessus."}
        </Card>
      ) : (
        <div className="grid gap-3">
          {orders.map((o: any) => {
            const agentSigned = (o.order_signatures ?? []).some((s: any) => s.role === "agent");
            const tracking = trackingOrderId === o.id;
            return (
              <Card key={o.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      <Link to="/orders/$id" params={{ id: o.id }} className="hover:underline">
                        Commande #{o.id.slice(0, 8)}
                      </Link>
                      {o.payment_method === "cod" && (
                        <Badge className="ml-2 bg-amber-500/15 text-amber-700">COD</Badge>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">{dateShort(o.created_at)}</p>
                    <p className="mt-2 text-sm"><strong>📍 Adresse :</strong> {o.delivery_address || "—"}</p>
                    {o.notes && <p className="mt-1 text-xs text-muted-foreground">✏️ {o.notes}</p>}
                    <div className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                      <div>
                        <span className="font-semibold">Acheteur :</span>{" "}
                        {o.buyer?.full_name ?? "—"}
                        {o.buyer?.phone && <> · <a href={`tel:${o.buyer.phone}`} className="text-primary hover:underline">{o.buyer.phone}</a></>}
                      </div>
                      <div>
                        <span className="font-semibold">Vendeur :</span>{" "}
                        {o.seller?.full_name ?? "—"}
                        {o.seller?.phone && <> · <a href={`tel:${o.seller.phone}`} className="text-primary hover:underline">{o.seller.phone}</a></>}
                      </div>
                    </div>
                    {(o.order_items ?? []).length > 0 && (
                      <details className="mt-2 text-xs">
                        <summary className="cursor-pointer font-semibold text-primary">
                          {o.order_items.length} article{o.order_items.length > 1 ? "s" : ""} à livrer
                        </summary>
                        <ul className="mt-1 divide-y rounded-md border">
                          {o.order_items.map((it: any) => (
                            <li key={it.id} className="flex justify-between px-2 py-1">
                              <span>{it.title_snapshot} × {it.quantity}</span>
                              <span className="font-medium">{fcfa(it.quantity * it.unit_price_cfa)}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Total commande</p>
                    <p className="font-display text-base font-semibold">{fcfa(o.total_cfa)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Frais livraison</p>
                    <p className="font-display text-lg font-bold text-primary">{fcfa(o.delivery_fee_fcfa)}</p>
                  </div>
                  <div className="flex w-full flex-wrap items-center gap-2 border-t pt-3">
                    {!agentSigned && (
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                        <Radio className={`h-4 w-4 ${tracking ? "animate-pulse text-emerald-600" : "text-muted-foreground"}`} />
                        <span>Position live</span>
                        <Switch checked={tracking}
                          onCheckedChange={(v) => setTrackingOrderId(v ? o.id : null)} />
                      </label>
                    )}
                    {!agentSigned && o.payment_method === "cod" && (
                      <Button variant="outline" size="sm" onClick={() => setCodOrder({ id: o.id, total: o.total_cfa })}>
                        <Smartphone className="mr-2 h-4 w-4" />Encaisser MoMo
                      </Button>
                    )}
                    {!agentSigned && (
                      <Button size="sm" onClick={() => setSignOrderId(o.id)}>
                        <CheckCircle2 className="mr-2 h-4 w-4" />Marquer livré
                      </Button>
                    )}
                    {agentSigned && <Badge className="bg-blue-500/15 text-blue-700">En attente client</Badge>}
                    <Button asChild size="sm" variant="outline">
                      <Link to="/orders/$id" params={{ id: o.id }}>
                        <Radio className="mr-1 h-3.5 w-3.5" />Détails
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="ghost">
                      <Link to="/orders/$id/ticket" params={{ id: o.id }}>
                        Reçu
                      </Link>
                    </Button>
                  </div>
                </div>
                {tracking && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs text-emerald-700">
                      {trackStatus === "live" && "📡 Votre position est partagée avec l'acheteur toutes les 15s."}
                      {trackStatus === "starting" && "Acquisition GPS…"}
                      {trackStatus === "error" && "Impossible d'accéder au GPS."}
                    </p>
                    <LiveDeliveryMap orderId={o.id} />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!signOrderId} onOpenChange={(v) => { if (!v) { setSignOrderId(null); setPin(""); setProofFile(null); setProofLink(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Confirmer la livraison</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            Demandez au client son <strong>code de livraison à 8 chiffres</strong> et saisissez-le
            ci-dessous. La saisie du bon code débloque immédiatement le paiement au vendeur.
          </p>
          <div>
            <Label>Code de livraison (8 chiffres)</Label>
            <Input inputMode="numeric" maxLength={8} value={pin}
              placeholder="12345678"
              className="text-center font-mono text-xl tracking-widest"
              onChange={(e) => setPin(e.target.value.replace(/\D/g,""))} />
          </div>
          <div className="space-y-2 border-t pt-3">
            <Label>Preuve de remise (facultatif)</Label>
            <Input type="file" accept="image/*,application/pdf"
              onChange={(e) => setProofFile(e.target.files?.[0] ?? null)} />
            <Input placeholder="ou coller un lien (ex : https://…)"
              value={proofLink} onChange={(e) => setProofLink(e.target.value)} />
            <p className="text-[11px] text-muted-foreground">
              Photo du colis remis, bon signé ou lien vers un document. Horodaté automatiquement.
            </p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSignOrderId(null)}>Annuler</Button>
            <Button onClick={() => sig.mutate()} disabled={sig.isPending || proofUploading || pin.length !== 8}>
              {sig.isPending || proofUploading ? "…" : "Confirmer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!codOrder} onOpenChange={(v) => { if (!v) { setCodOrder(null); setCodPhone(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Encaisser Mobile Money</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            Envoyer une demande de paiement de <strong>{codOrder && fcfa(codOrder.total)}</strong> sur
            le téléphone du client. Il devra confirmer sur son mobile avant que vous puissiez marquer la livraison.
          </p>
          <div className="space-y-3">
            <div>
              <Label>Opérateur</Label>
              <div className="mt-1 flex gap-2">
                {[
                  { v: "cm.mtn" as const, l: "MTN MoMo" },
                  { v: "cm.orange" as const, l: "Orange Money" },
                ].map((op) => (
                  <button key={op.v} type="button"
                    onClick={() => setCodChannel(op.v)}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      codChannel === op.v ? "border-primary bg-primary/10 text-primary" : "border-muted"
                    }`}>{op.l}</button>
                ))}
              </div>
            </div>
            <div>
              <Label>Numéro Mobile Money du client</Label>
              <Input inputMode="tel" placeholder="6XXXXXXXX" value={codPhone}
                onChange={(e) => setCodPhone(e.target.value.replace(/\s+/g, ""))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCodOrder(null)}>Annuler</Button>
            <Button onClick={() => codMut.mutate()} disabled={codMut.isPending || codPhone.length < 8}>
              {codMut.isPending ? "Envoi…" : <><Smartphone className="mr-2 h-4 w-4" />Envoyer la demande</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

function AgencySetup({ onSaved, upsertFn }: { onSaved: () => void; upsertFn: any }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [region, setRegion] = useState("");
  const [fee, setFee] = useState("1000");
  const [serviceType, setServiceType] = useState<"urban" | "interurban" | "both">("both");
  const mut = useMutation({
    mutationFn: async () => upsertFn({ data: {
      name, phone: phone || undefined, region: region || undefined,
      base_fee_fcfa: Math.round(Number(fee) || 0),
      service_type: serviceType,
    }}),
    onSuccess: () => { toast.success("Agence créée. En attente d'activation."); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="container-app py-10">
      <Card className="mx-auto max-w-lg p-6">
        <div className="mb-4 flex items-center gap-2 text-primary">
          <Building2 className="h-5 w-5" /><h1 className="font-display text-2xl font-bold">Créer mon agence</h1>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          Renseignez votre agence de livraison. Elle sera visible pour les acheteurs après activation par l'admin.
        </p>
        <div className="space-y-3">
          <div><Label>Nom de l'agence *</Label><Input value={name} onChange={(e)=>setName(e.target.value)} /></div>
          <div><Label>Téléphone</Label><Input value={phone} onChange={(e)=>setPhone(e.target.value)} /></div>
          <div><Label>Région</Label><Input value={region} onChange={(e)=>setRegion(e.target.value)} placeholder="Centre, Littoral, …" /></div>
          <div>
            <Label>Type de service</Label>
            <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={serviceType} onChange={(e) => setServiceType(e.target.value as any)}>
              <option value="urban">Urbaine (même ville)</option>
              <option value="interurban">Interurbaine (entre villes)</option>
              <option value="both">Les deux</option>
            </select>
          </div>
          <div><Label>Frais de base (FCFA)</Label><Input type="number" value={fee} onChange={(e)=>setFee(e.target.value)} /></div>
          <Button className="w-full" onClick={() => mut.mutate()} disabled={mut.isPending || !name}>
            {mut.isPending ? "…" : <><Truck className="mr-2 h-4 w-4" />Créer l'agence</>}
          </Button>
        </div>
      </Card>
    </div>
  );
}

function AgencyInlineCreate({ upsertFn, onSaved }: { upsertFn: any; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [region, setRegion] = useState("");
  const [fee, setFee] = useState("1000");
  const [serviceType, setServiceType] = useState<"urban" | "interurban" | "both">("both");
  const mut = useMutation({
    mutationFn: async () => upsertFn({ data: {
      name, phone: phone || undefined, region: region || undefined,
      base_fee_fcfa: Math.round(Number(fee) || 0),
      service_type: serviceType,
    }}),
    onSuccess: () => { toast.success("Agence créée. En attente d'activation."); setOpen(false); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Building2 className="mr-2 h-4 w-4" />Créer mon agence</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Créer mon agence</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Nom *</Label><Input value={name} onChange={(e)=>setName(e.target.value)} /></div>
          <div><Label>Téléphone</Label><Input value={phone} onChange={(e)=>setPhone(e.target.value)} /></div>
          <div><Label>Région</Label><Input value={region} onChange={(e)=>setRegion(e.target.value)} placeholder="Centre, Littoral…" /></div>
          <div>
            <Label>Type de service</Label>
            <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={serviceType} onChange={(e) => setServiceType(e.target.value as any)}>
              <option value="urban">Urbaine (même ville)</option>
              <option value="interurban">Interurbaine (entre villes)</option>
              <option value="both">Les deux</option>
            </select>
          </div>
          <div><Label>Frais de base (FCFA)</Label><Input type="number" value={fee} onChange={(e)=>setFee(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
          <Button onClick={() => mut.mutate()} disabled={mut.isPending || !name}>
            {mut.isPending ? "…" : "Créer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
