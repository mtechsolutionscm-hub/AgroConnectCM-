import { sanitizeColorsForCanvas } from "@/lib/pdf-colors";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { useServerFn } from "@tanstack/react-start";
import { signDelivery, updateOrderDelivery } from "@/lib/checkout.functions";
import { reconcileOrderPayment } from "@/lib/notchpay-reconcile.functions";


import { openDispute } from "@/lib/admin.functions";
import { ArrowLeft, Package, Truck, ShieldCheck, CheckCircle2, Wallet, AlertTriangle, MapPin, Printer, Download, QrCode, CreditCard, XCircle, Clock } from "lucide-react";
import { LiveDeliveryMap } from "@/components/live-delivery-map";
import { OrderEventsTimeline } from "@/components/order-events-timeline";
import { QRCodeSVG } from "qrcode.react";



export const Route = createFileRoute("/orders/$id")({
  head: () => ({ meta: [{ title: "Commande — AgroConnect" }] }),
  component: OrderDetail,
});

const STATUS_META: Record<string, { label: string; className: string }> = {
  pending_payment: { label: "En attente de paiement", className: "bg-amber-500/15 text-amber-700" },
  pending: { label: "En attente", className: "bg-amber-500/15 text-amber-700" },
  paid: { label: "Payée", className: "bg-blue-500/15 text-blue-700" },
  confirmed: { label: "Confirmée", className: "bg-blue-500/15 text-blue-700" },
  preparing: { label: "En préparation", className: "bg-blue-500/15 text-blue-700" },
  shipped: { label: "Expédiée", className: "bg-indigo-500/15 text-indigo-700" },
  delivered_by_agent: { label: "Livrée (agent)", className: "bg-emerald-500/15 text-emerald-700" },
  delivered_confirmed: { label: "Réception confirmée", className: "bg-emerald-500/15 text-emerald-700" },
  settled: { label: "Réglée", className: "bg-emerald-600/20 text-emerald-800" },
  cancelled: { label: "Annulée", className: "bg-red-500/15 text-red-700" },
  refunded: { label: "Remboursée", className: "bg-red-500/15 text-red-700" },
};

function OrderDetail() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const signFn = useServerFn(signDelivery);
  const disputeFn = useServerFn(openDispute);

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);


  const { data: order } = useQuery({
    queryKey: ["order", id],
    enabled: !!user,
    // Filet de sécurité si la connexion realtime tombe.
    refetchInterval: 30000,
    queryFn: async () => {
      const { data } = await supabase.from("orders")
        .select("*, order_items(*), order_escrow(*), order_signatures(*), delivery_agencies(name, phone)")
        .eq("id", id).single();
      return data;
    },
  });

  // Impression immédiate du reçu après passage de commande (#print).
  useEffect(() => {
    if (!order || typeof window === "undefined") return;
    if (window.location.hash !== "#print") return;
    const t = setTimeout(() => {
      window.print();
      history.replaceState(null, "", window.location.pathname);
    }, 500);
    return () => clearTimeout(t);
  }, [order]);

  // Téléchargement automatique du reçu PDF : soit via #download, soit dès que
  // le paiement d'une commande fraîchement passée est confirmé.
  useEffect(() => {
    if (!order || typeof window === "undefined") return;
    const flagKey = `agc-autodl-${id}`;
    const hashAsk = window.location.hash === "#download";
    const pendingAsk = sessionStorage.getItem(flagKey) === "1";
    if (!hashAsk && !pendingAsk) return;
    const paid = ["paid", "preparing", "shipped", "delivered_by_agent", "delivered_confirmed", "settled"]
      .includes(order.status);
    if (!hashAsk && !paid) return;
    const t = setTimeout(() => {
      sessionStorage.removeItem(flagKey);
      if (window.location.hash === "#download") {
        history.replaceState(null, "", window.location.pathname);
      }
      void downloadReceiptPdf();
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, id]);



  // Realtime : chaque changement de la commande / signature / expédition
  // invalide immédiatement le cache — le stepper et la barre passent à l'étape
  // suivante sans attendre le prochain poll.
  useEffect(() => {
    if (!user) return;
    const channel = supabase.channel(`order-live-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ["order", id] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "order_signatures", filter: `order_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ["order", id] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "shipments", filter: `order_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ["order", id] }))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, user, qc]);

  const { data: deliveryCode } = useQuery({
    queryKey: ["order-code", id],
    enabled: !!user && !!order && order.buyer_id === user.id,
    queryFn: async () => {
      const { data } = await supabase.from("order_delivery_codes")
        .select("code").eq("order_id", id).maybeSingle();
      return data?.code ?? null;
    },
  });

  const { data: events = [] } = useQuery({
    queryKey: ["order-events", id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("order_events")
        .select("kind, created_at").eq("order_id", id)
        .order("created_at", { ascending: true });
      return (data ?? []) as { kind: string; created_at: string }[];
    },
  });
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`order-events-live-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_events", filter: `order_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ["order-events", id] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, user, qc]);

  // NotchPay payment transactions attached to this order
  const { data: payments = [] } = useQuery({
    queryKey: ["order-payments", id],
    enabled: !!user,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data } = await supabase.from("wallet_transactions")
        .select("id, status, amount_fcfa, provider, provider_ref, created_at, metadata, description")
        .eq("related_order_id", id)
        .eq("provider", "notchpay")
        .order("created_at", { ascending: false });
      return (data ?? []) as any[];
    },
  });

  const stepDates = ((): Record<string, string | null> => {
    const first = (kinds: string[]) => events.find((e) => kinds.includes(e.kind))?.created_at ?? null;
    return {
      created: first(["order_created"]) ?? order?.created_at ?? null,
      paid: first(["status_paid"]),
      preparing: first(["status_preparing"]),
      shipped: first(["status_shipped"]),
      delivered: first(["signed_by_agent", "status_delivered_by_agent", "signed_by_buyer", "status_delivered_confirmed"])
        ?? order?.delivered_at ?? null,
      settled: first(["status_settled"]) ?? order?.settled_at ?? null,
    };
  })();


  const [pin, setPin] = useState("");
  const [open, setOpen] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const receiptRef = useRef<HTMLDivElement>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  async function downloadReceiptPdf() {
    if (!receiptRef.current) return;
    setPdfBusy(true);
    try {
      const mod: any = await import("html2pdf.js");
      const html2pdf = mod.default ?? mod;
      await html2pdf()
        .set({
          margin: 10,
          filename: `recu-${id.slice(0, 8).toUpperCase()}.pdf`,
          image: { type: "jpeg", quality: 0.95 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff", onclone: (d: Document) => sanitizeColorsForCanvas(d) },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        })
        .from(receiptRef.current)
        .save();
    } catch (e: any) {
      toast.error("Téléchargement PDF impossible", { description: e?.message });
    } finally {
      setPdfBusy(false);
    }
  }
  const isBuyer = order?.buyer_id === user?.id;
  const hasBuyerSig = (order?.order_signatures ?? []).some((s: any) => s.role === "buyer");
  const hasAgentSig = (order?.order_signatures ?? []).some((s: any) => s.role === "agent");

  const sig = useMutation({
    mutationFn: async () => signFn({ data: { order_id: id, role: "buyer" } }),
    onSuccess: () => {
      toast.success("Réception confirmée ✓ Le vendeur sera crédité.");
      setOpen(false); setPin("");
      qc.invalidateQueries({ queryKey: ["order", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });


  const dispute = useMutation({
    mutationFn: async () => disputeFn({ data: { order_id: id, reason: disputeReason }}),
    onSuccess: () => {
      toast.success("Litige signalé — un administrateur va examiner");
      setDisputeOpen(false); setDisputeReason("");
      qc.invalidateQueries({ queryKey: ["order", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!user || !order) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;

  const isCod = order.payment_method === "cod";
  const baseStatus = STATUS_META[order.status] ?? { label: order.status, className: "" };
  const status = isCod && ["paid","preparing","shipped"].includes(order.status)
    ? { label: "Paiement à la livraison", className: "bg-amber-500/15 text-amber-700" }
    : baseStatus;
  const esc = order.order_escrow;

  // Progress %: 0=created, 20=paid, 40=preparing, 65=shipped, 90=delivered, 100=settled
  const progress =
    order.status === "settled" ? 100
    : hasBuyerSig || order.status === "delivered_confirmed" ? 95
    : hasAgentSig || order.status === "delivered_by_agent" ? 85
    : order.status === "shipped" ? 65
    : order.status === "preparing" ? 40
    : order.status === "paid" ? 20
    : 5;
  const isPickup = (order as any).fulfillment_mode === "pickup";
  const showMap = !isPickup && ["paid","preparing","shipped","delivered_by_agent"].includes(order.status);
  const eta = order.status === "shipped" ? "Livraison prévue aujourd'hui"
    : order.status === "preparing" ? "Emballage en cours — expédition sous 24h"
    : order.status === "paid" ? (isCod ? "Commande confirmée — paiement à la livraison" : "Paiement confirmé — préparation à venir")
    : order.status === "delivered_by_agent" ? (isCod ? "Livrée — payez le livreur puis confirmez" : "Livrée — confirmez la réception")
    : order.status === "settled" ? "Commande réglée ✓"
    : status.label;

  return (
    <div className="min-h-screen bg-cream/40 pb-24">
      {/* Top bar */}
      <div className="sticky top-0 z-20 border-b bg-background/95 px-4 py-2 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <Button variant="ghost" size="sm" asChild className="-ml-2">
            <Link to="/orders"><ArrowLeft className="mr-1 h-4 w-4" />Retour</Link>
          </Button>
          <div className="min-w-0 text-center">
            <p className="truncate font-display text-sm font-bold">Commande #{id.slice(0,8)}</p>
            <p className="text-[10px] text-muted-foreground">{dateShort(order.created_at)}</p>
          </div>
          <Badge className={status.className}>{status.label}</Badge>
        </div>
      </div>

      {/* Hero suivi — carte + bulle statut + barre progression */}
      <section className="mx-auto max-w-4xl px-4 pt-4">
        <Card className="relative overflow-hidden p-0 shadow-lift">
          {showMap ? (
            <div className="h-56 md:h-72">
              <LiveDeliveryMap orderId={id} />
            </div>
          ) : (
            <div className="relative h-40 bg-gradient-to-br from-forest to-forest/80 md:h-52">
              <svg className="absolute inset-0 h-full w-full opacity-20" viewBox="0 0 400 200" fill="none">
                <path d="M0,140 Q100,80 200,150 T400,120" stroke="oklch(0.96 0.02 85)" strokeWidth="2" strokeDasharray="4 6" />
                <circle cx="60" cy="140" r="5" fill="oklch(0.72 0.13 80)" />
                <circle cx="340" cy="130" r="5" fill="oklch(0.72 0.12 155)" />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center text-cream">
                <div>
                  <div className="mx-auto mb-2 grid h-14 w-14 place-items-center rounded-2xl bg-cream/10 backdrop-blur">
                    <Truck className="h-7 w-7 text-gold" />
                  </div>
                  <p className="font-display text-base font-bold">{eta}</p>
                </div>
              </div>
            </div>
          )}

          {/* Bulle statut flottante */}
          <div className="absolute right-4 top-4 z-[1000] rounded-2xl bg-forest px-3 py-2 text-cream shadow-lift">
            <p className="text-[9px] font-bold uppercase tracking-wider text-gold">Statut</p>
            <p className="text-xs font-bold leading-tight">{eta}</p>
          </div>

          {/* Barre progression */}
          <div className="border-t bg-background p-4">
            <div className="mb-2 flex items-end justify-between">
              <div>
                <p className="font-display text-3xl font-black text-forest">{progress}%</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Trajet parcouru</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-wider text-leaf">Prochaine étape</p>
                <p className="text-sm font-semibold">
                  {progress < 20 ? "Confirmation paiement"
                    : progress < 40 ? "Préparation"
                    : progress < 65 ? "Expédition"
                    : progress < 85 ? "Livraison"
                    : progress < 100 ? "Confirmation réception"
                    : "Terminée"}
                </p>
              </div>
            </div>
            <div className="relative h-2.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-gradient-to-r from-leaf via-primary to-gold transition-all duration-700"
                style={{ width: `${progress}%` }}
              >
                <div className="h-full w-full animate-pulse bg-white/20" />
              </div>
            </div>

            {/* Route pill départ → arrivée */}
            <div className="mt-4 flex items-center justify-between gap-2">
              <div className="text-center">
                <div className="mx-auto mb-1 grid h-9 w-9 place-items-center rounded-full border-2 border-leaf/40 bg-leaf/10 font-black text-forest">
                  <MapPin className="h-4 w-4" />
                </div>
                <p className="text-[10px] font-bold uppercase text-muted-foreground">Départ</p>
              </div>
              <div className="relative flex-1">
                <div className="h-0.5 bg-gradient-to-r from-leaf via-primary to-gold" />
                <span
                  className="absolute -top-2 text-lg transition-all duration-700"
                  style={{ left: `calc(${progress}% - 12px)` }}
                >🚚</span>
              </div>
              <div className="text-center">
                <div className="mx-auto mb-1 grid h-9 w-9 place-items-center rounded-full border-2 border-gold/50 bg-gold/10 font-black text-forest">
                  <MapPin className="h-4 w-4" />
                </div>
                <p className="text-[10px] font-bold uppercase text-muted-foreground">Arrivée</p>
              </div>
            </div>
          </div>
        </Card>
      </section>

      <div className="mx-auto mt-4 grid max-w-4xl gap-4 px-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">

          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold"><Package className="h-4 w-4" />Articles</h2>
            <ul className="divide-y text-sm">
              {(order.order_items ?? []).map((it: any) => (
                <li key={it.id} className="flex justify-between py-2">
                  <span>{it.title_snapshot} × {it.quantity}</span>
                  <span className="font-medium">{fcfa(it.quantity * it.unit_price_cfa)}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold"><Truck className="h-4 w-4" />Livraison</h2>
            <p className="text-sm">{order.delivery_address}</p>
            {order.delivery_agencies && (
              <p className="mt-1 text-xs text-muted-foreground">
                Agence : {order.delivery_agencies.name}
                {order.delivery_agencies.phone && ` · ${order.delivery_agencies.phone}`}
              </p>
            )}
            {order.notes && <p className="mt-2 text-sm text-muted-foreground">Note : {order.notes}</p>}
          </Card>

          {isBuyer && order.status === "pending_payment" && (
            <EditDeliveryCard order={order} onDone={() => qc.invalidateQueries({ queryKey: ["order", id] })} />
          )}



          {isBuyer && deliveryCode && !hasAgentSig && (
            <Card className="border-primary/40 bg-primary/5 p-5">
              <h2 className="mb-2 flex items-center gap-2 font-semibold text-primary">
                <ShieldCheck className="h-4 w-4" />Code de livraison
              </h2>
              <p className="mb-3 text-sm text-muted-foreground">
                Communiquez ce code à l'agent uniquement lorsque vous recevez votre commande.
                Il débloquera automatiquement le paiement au vendeur.
              </p>
              <div className="rounded-lg border-2 border-dashed border-primary/50 bg-background p-4 text-center">
                <p className="font-mono text-3xl font-bold tracking-[0.4em] text-primary">
                  {deliveryCode}
                </p>
              </div>
            </Card>
          )}

          {isBuyer && (order.status === "paid" || order.status === "shipped") && !hasBuyerSig && !hasAgentSig && (
            <Card className="p-5">
              <h2 className="mb-2 flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-primary" />Déjà reçue ?
              </h2>
              <p className="mb-3 text-sm text-muted-foreground">
                Si l'agent n'a pas pu saisir le code, vous pouvez confirmer manuellement la réception.
              </p>
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="w-full">
                    <CheckCircle2 className="mr-2 h-4 w-4" />J'ai reçu ma commande
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Confirmer la réception</DialogTitle></DialogHeader>
                  <p className="text-sm text-muted-foreground">
                    Confirmez que vous avez bien reçu la commande. Cela débloquera le paiement au vendeur.
                  </p>
                  <DialogFooter>
                    <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
                    <Button onClick={() => sig.mutate()} disabled={sig.isPending}>
                      {sig.isPending ? "…" : "Confirmer la réception"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </Card>
          )}



          <Card className="p-5">
            <h2 className="mb-4 flex items-center gap-2 font-semibold">
              <Truck className="h-4 w-4 text-primary" />Suivi de la commande
            </h2>
            <OrderStepper
              status={order.status}
              isCod={isCod}
              hasAgentSig={hasAgentSig}
              hasBuyerSig={hasBuyerSig}
              stepDates={stepDates}
            />
          </Card>

          <OrderEventsTimeline orderId={id} />

          {order.dispute_status === "open" && (
            <Card className="border-amber-400/60 bg-amber-50/50 p-5 dark:bg-amber-900/20">
              <p className="flex items-center gap-2 font-semibold text-amber-700">
                <AlertTriangle className="h-4 w-4" />Litige en cours
              </p>
              {order.dispute_reason && <p className="mt-1 text-sm">{order.dispute_reason}</p>}
              <p className="mt-1 text-xs text-muted-foreground">Un administrateur va statuer.</p>
            </Card>
          )}

          {isBuyer && !order.dispute_status && !["settled","refunded","cancelled"].includes(order.status) && (
            <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="text-amber-700">
                  <AlertTriangle className="mr-1 h-4 w-4" />Signaler un problème
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Ouvrir un litige</DialogTitle></DialogHeader>
                <div>
                  <Label>Décrivez le problème</Label>
                  <Textarea rows={4} value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Ex : produit non conforme, quantité manquante…" />
                </div>
                <DialogFooter>
                  <Button variant="ghost" onClick={() => setDisputeOpen(false)}>Annuler</Button>
                  <Button onClick={() => dispute.mutate()} disabled={dispute.isPending || disputeReason.length < 5}>
                    {dispute.isPending ? "…" : "Envoyer"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>

        <Card ref={receiptRef} id="receipt-print" className="h-fit p-5 print:border-0 print:p-0 print:shadow-none">
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold">Récapitulatif</h2>
              <p className="hidden text-[11px] text-muted-foreground print:block">
                AgroConnect · Commande #{order.id.slice(0, 8).toUpperCase()} ·{" "}
                {new Date(order.created_at).toLocaleString("fr-FR")}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
              <Button size="sm" variant="outline" onClick={downloadReceiptPdf} disabled={pdfBusy}>
                <Download className="mr-1 h-3.5 w-3.5" />{pdfBusy ? "Génération…" : "PDF"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => window.print()}>
                <Printer className="mr-1 h-3.5 w-3.5" />Imprimer
              </Button>
            </div>
          </div>
          <div className="space-y-1 text-sm">

            <Row label="Sous-total" value={fcfa(esc?.subtotal_fcfa ?? 0)} />
            <Row label="Livraison" value={fcfa(order.delivery_fee_fcfa)} />
            <div className="mt-2 flex justify-between border-t pt-2">
              <span className="font-semibold">Total</span>
              <span className="font-display text-lg font-bold">{fcfa(order.total_cfa)}</span>
            </div>
          </div>
          {esc && (
            <div className="mt-4 rounded-lg bg-accent/40 p-3 text-xs">
              <p className="mb-1 flex items-center gap-1 font-medium"><Wallet className="h-3 w-3" />Escrow</p>
              <Row label="Commission plateforme" value={fcfa(esc.platform_fee_fcfa)} />
              {esc.coop_fee_fcfa > 0 && <Row label="Commission coop." value={fcfa(esc.coop_fee_fcfa)} />}
              <Row label="Frais livraison (bloqué)" value={fcfa(esc.delivery_fee_fcfa)} />
              <Row label="Vendeur (bloqué)" value={fcfa(esc.seller_net_fcfa)} />
              <p className="mt-1 text-muted-foreground">Statut : {esc.status}</p>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between rounded-lg border bg-background p-3 text-xs">
            <span className="text-muted-foreground">Mode de récupération</span>
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${isPickup ? "bg-blue-500/15 text-blue-700" : "bg-emerald-500/15 text-emerald-700"}`}>
              {isPickup ? "Retrait sur place" : "Livraison à domicile"}
            </span>
          </div>

          <PaymentStatusCard orderId={order.id} payments={payments} paymentMethod={order.payment_method} isCod={isCod} orderStatus={order.status} />



          {/* QR receipt / packing ticket */}
          <div className="mt-4 rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-3">
            <p className="mb-2 flex items-center gap-1 text-xs font-bold text-primary">
              <QrCode className="h-3.5 w-3.5" />Reçu QR
            </p>
            <div className="flex items-center gap-3">
              <div className="shrink-0 rounded bg-white p-1.5">
                <QRCodeSVG
                  value={`${typeof window !== "undefined" ? window.location.origin : "https://www.agroconnectcm.com"}/verify/${order.id}`}
                  size={80} level="M"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Scannez pour voir le statut en direct de la commande (page publique de vérification). Le QR figure aussi sur le bon d'emballage.
              </p>
            </div>
            <Button asChild size="sm" variant="outline" className="mt-3 w-full print:hidden">
              <Link to="/orders/$id/ticket" params={{ id: order.id }}>
                <Printer className="mr-1 h-3.5 w-3.5" />Bon d'emballage / Reçu
              </Link>
            </Button>
          </div>
        </Card>
      </div>

      <style>{`
        @media print {
          @page { margin: 12mm; size: A4; }
          body * { visibility: hidden !important; }
          #receipt-print, #receipt-print * { visibility: visible !important; }
          #receipt-print {
            position: absolute; inset: 0 auto auto 0;
            width: 100%; background: #fff !important; color: #000 !important;
          }
        }
      `}</style>
    </div>
  );
}


function Row({ label, value }: { label: string; value: string }) {
  return (<div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span>{value}</span></div>);
}

function PaymentStatusCard({ orderId, payments, paymentMethod, isCod, orderStatus }: {
  orderId: string; payments: any[]; paymentMethod?: string | null; isCod: boolean; orderStatus: string;
}) {
  const latest = payments[0];
  const label = paymentMethod === "momo" ? "Mobile Money (NotchPay)"
    : paymentMethod === "wallet" ? "Portefeuille interne"
    : paymentMethod === "cod" ? "Paiement à la livraison" : "—";

  let statusLabel = "En attente";
  let statusClass = "bg-amber-500/15 text-amber-700";
  let Icon: any = Clock;
  if (isCod) {
    statusLabel = orderStatus === "settled" ? "Payé au livreur" : "À payer à la livraison";
    statusClass = orderStatus === "settled" ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700";
    Icon = orderStatus === "settled" ? CheckCircle2 : Clock;
  } else if (latest) {
    if (latest.status === "completed") { statusLabel = "Succès"; statusClass = "bg-emerald-500/15 text-emerald-700"; Icon = CheckCircle2; }
    else if (latest.status === "failed") { statusLabel = "Échec"; statusClass = "bg-red-500/15 text-red-700"; Icon = XCircle; }
    else if (latest.status === "cancelled") { statusLabel = "Annulé"; statusClass = "bg-red-500/15 text-red-700"; Icon = XCircle; }
    else { statusLabel = "En attente"; statusClass = "bg-amber-500/15 text-amber-700"; Icon = Clock; }
  } else if (["paid","preparing","shipped","delivered_by_agent","delivered_confirmed","settled"].includes(orderStatus)) {
    statusLabel = "Succès"; statusClass = "bg-emerald-500/15 text-emerald-700"; Icon = CheckCircle2;
  }

  const meta = latest?.metadata ?? {};
  const webhookMeta = meta?.webhook ?? {};
  const trxRef = webhookMeta.reference || webhookMeta.trxref || meta.trx_ref || null;
  const providerStatus: string | null = webhookMeta.status || meta.provider_status || null;

  // Historique webhook retiré du reçu — la réconciliation reste disponible ci-dessous.


  const providerStatusClass = providerStatus === "complete" ? "bg-emerald-500/15 text-emerald-700"
    : providerStatus === "failed" || providerStatus === "canceled" || providerStatus === "rejected" ? "bg-red-500/15 text-red-700"
    : "bg-amber-500/15 text-amber-700";

  // Manual reconcile — polls NotchPay live for every attempt tied to this order.
  const qc = useQueryClient();
  const reconcile = useServerFn(reconcileOrderPayment);
  const reconcileMut = useMutation({
    mutationFn: () => reconcile({ data: { order_id: orderId } }),
    onSuccess: (r: any) => {
      if (r.recovered > 0) toast.success(`Paiement récupéré (${r.recovered}/${r.attempts}) — statut : ${r.order_status}`);
      else toast.info(`Aucun changement — ${r.attempts} tentative(s) vérifiée(s)`);
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["notchpay-events", orderId] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Réconciliation impossible"),
  });

  const notFinal = !isCod && orderStatus === "pending_payment";

  return (
    <div className="mt-4 rounded-lg border bg-background p-3 text-xs">
      <p className="mb-2 flex items-center gap-1 font-bold">
        <CreditCard className="h-3.5 w-3.5" />Paiement
      </p>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Méthode</span>
          <span className="font-medium">{label}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Statut interne</span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${statusClass}`}>
            <Icon className="h-3 w-3" />{statusLabel}
          </span>
        </div>
        {providerStatus && (
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Statut NotchPay</span>
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${providerStatusClass}`}>
              {providerStatus}
            </span>
          </div>
        )}
        {latest?.provider_ref && (
          <div className="flex items-start justify-between gap-2">
            <span className="text-muted-foreground">provider_ref</span>
            <span className="break-all text-right font-mono text-[10px]">{latest.provider_ref}</span>
          </div>
        )}
        {trxRef && (
          <div className="flex items-start justify-between gap-2">
            <span className="text-muted-foreground">Réf. NotchPay</span>
            <span className="break-all text-right font-mono text-[10px]">{String(trxRef)}</span>
          </div>
        )}
        {latest?.created_at && (
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Dernière mise à jour</span>
            <span>{new Date(latest.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</span>
          </div>
        )}
      </div>

      {(notFinal || latest?.status === "failed" || latest?.status === "pending") && (
        <Button
          size="sm" variant="outline" className="mt-3 h-7 w-full text-[11px] print:hidden"
          onClick={() => reconcileMut.mutate()} disabled={reconcileMut.isPending}
        >
          {reconcileMut.isPending ? "Vérification…" : "Réconcilier avec NotchPay"}
        </Button>
      )}






      {payments.length > 1 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-muted-foreground">
            Tentatives ({payments.length})
          </summary>
          <ul className="mt-1 space-y-1">
            {payments.slice(1).map((p) => (
              <li key={p.id} className="flex justify-between border-t pt-1">
                <span>{p.status}</span>
                <span className="font-mono text-[10px]">{p.provider_ref?.slice(0, 24)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}


const STEPS = [
  { key: "created", label: "Commande passée", icon: Package },
  { key: "paid", label: "Paiement confirmé", icon: ShieldCheck },
  { key: "preparing", label: "Préparation / Emballage", icon: Package },
  { key: "shipped", label: "Expédiée · en route", icon: Truck },
  { key: "delivered", label: "Livrée", icon: MapPin },
  { key: "settled", label: "Réglée au vendeur", icon: CheckCircle2 },
] as const;

function fmtDT(iso?: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

function OrderStepper({ status, isCod, hasAgentSig, hasBuyerSig, stepDates }: {
  status: string; isCod?: boolean; hasAgentSig: boolean; hasBuyerSig: boolean;
  stepDates: Record<string, string | null>;
}) {
  const paid = ["paid","preparing","shipped","delivered_by_agent","delivered_confirmed","settled"].includes(status);
  const preparing = ["preparing","shipped","delivered_by_agent","delivered_confirmed","settled"].includes(status);
  const shipped = ["shipped","delivered_by_agent","delivered_confirmed","settled"].includes(status);
  const delivered = hasAgentSig || hasBuyerSig || ["delivered_by_agent","delivered_confirmed","settled"].includes(status);
  const settled = status === "settled";

  const done: Record<string, boolean> = {
    created: true, paid, preparing, shipped, delivered, settled,
  };
  const currentIdx = STEPS.findIndex((s) => !done[s.key]);
  const activeIdx = currentIdx === -1 ? STEPS.length - 1 : currentIdx;

  return (
    <ol className="relative space-y-4">
      {STEPS.map((s, i) => {
        const Icon = s.icon;
        const isDone = done[s.key];
        const isActive = i === activeIdx && !isDone;
        const date = stepDates[s.key];
        return (
          <li key={s.key} className="relative flex gap-3">
            {i < STEPS.length - 1 && (
              <span className={`absolute left-4 top-8 h-full w-0.5 ${isDone ? "bg-emerald-500" : "bg-muted"}`} />
            )}
            <span className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 transition
              ${isDone ? "border-emerald-500 bg-emerald-500 text-white"
                : isActive ? "animate-pulse border-primary bg-primary/10 text-primary"
                : "border-muted bg-background text-muted-foreground"}`}>
              <Icon className="h-4 w-4" />
            </span>
            <div className="flex-1 pb-2">
              <p className={`text-sm font-medium ${isDone ? "text-foreground" : isActive ? "text-primary" : "text-muted-foreground"}`}>
                {isCod && s.key === "paid" ? "Commande confirmée (paiement à la livraison)" : s.label}
                {isActive && <span className="ml-2 text-xs font-normal text-primary">· en cours</span>}
              </p>
              {isDone && date ? (
                <p className="text-xs text-muted-foreground">{fmtDT(date)}</p>
              ) : isActive ? (
                <p className="text-xs italic text-muted-foreground">En attente…</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function EditDeliveryCard({ order, onDone }: { order: any; onDone: () => void }) {
  const updateFn = useServerFn(updateOrderDelivery);
  const isCod = order.payment_method === "cod";
  const [editing, setEditing] = useState(false);
  const [mode, setMode] = useState<"delivery" | "pickup">(order.fulfillment_mode ?? "delivery");
  const [serviceType, setServiceType] = useState<"urban" | "interurban">("urban");
  const [agencyId, setAgencyId] = useState<string>(order.delivery_agency_id ?? "");
  const [address, setAddress] = useState<string>(order.delivery_address ?? "");
  const weight = Number(order.total_weight_kg ?? 0);

  const { data: agencies = [] } = useQuery({
    queryKey: ["edit-agencies-quote"],
    enabled: editing,
    queryFn: async () => {
      const { data } = await supabase.from("delivery_agencies")
        .select("id, name, base_fee_fcfa, fee_tiers, service_type, phone")
        .eq("is_active", true);
      return (data ?? []) as any[];
    },
  });
  const filtered = agencies
    .filter((a: any) => a.service_type === serviceType || a.service_type === "both")
    .map((a: any) => {
      // Reuse the same tier picker as /checkout
      const tiers = Array.isArray(a.fee_tiers) ? a.fee_tiers : [];
      const sorted = tiers.slice().sort((x: any, y: any) => Number(x.max_kg) - Number(y.max_kg));
      const hit = sorted.find((t: any) => weight <= Number(t.max_kg));
      const fee = hit ? Math.max(0, Math.round(Number(hit.fee_fcfa))) : Number(a.base_fee_fcfa ?? 0);
      return { ...a, fee };
    })
    .sort((x: any, y: any) => x.fee - y.fee);

  useEffect(() => {
    if (mode !== "delivery" || filtered.length === 0) return;
    if (!filtered.some((a: any) => a.id === agencyId)) setAgencyId(filtered[0].id);
  }, [filtered, mode, agencyId]);

  const selected = filtered.find((a: any) => a.id === agencyId);
  const newFee = mode === "pickup" ? 0 : (selected?.fee ?? 0);

  const mut = useMutation({
    mutationFn: async () => updateFn({ data: {
      order_id: order.id,
      fulfillment_mode: mode,
      delivery_agency_id: mode === "delivery" ? agencyId : undefined,
      address: address.trim() || undefined,
    }}),
    onSuccess: (res: any) => {
      toast.success(`Livraison mise à jour · nouveau total ${fcfa(res.total_cfa)}`);
      setEditing(false);
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!editing) {
    return (
      <Card className="border-dashed p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Modifier la livraison</p>
            <p className="text-xs text-muted-foreground">Vous pouvez changer le mode ou l'agence tant que la commande n'est pas payée.</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Modifier</Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><Truck className="h-4 w-4" />Modifier la livraison</h2>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <button type="button"
          className={`rounded-lg border p-3 text-left text-sm ${mode === "delivery" ? "border-primary bg-primary/5" : ""}`}
          onClick={() => setMode("delivery")}>
          <p className="font-semibold">Livraison à domicile</p>
          <p className="text-xs text-muted-foreground">Coursier / agence</p>
        </button>
        <button type="button" disabled={isCod}
          className={`rounded-lg border p-3 text-left text-sm ${mode === "pickup" ? "border-primary bg-primary/5" : ""} ${isCod ? "opacity-50" : ""}`}
          onClick={() => !isCod && setMode("pickup")}>
          <p className="font-semibold">Retrait sur place</p>
          <p className="text-xs text-muted-foreground">{isCod ? "Indisponible en COD" : "Frais 0 FCFA"}</p>
        </button>
      </div>

      {mode === "delivery" && (
        <>
          <div className="mb-3 flex gap-2">
            <Button type="button" size="sm" variant={serviceType === "urban" ? "default" : "outline"} onClick={() => setServiceType("urban")}>Urbaine</Button>
            <Button type="button" size="sm" variant={serviceType === "interurban" ? "default" : "outline"} onClick={() => setServiceType("interurban")}>Interurbaine</Button>
          </div>
          <Label className="text-xs">Agence de livraison</Label>
          {filtered.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">Aucune agence disponible pour ce type.</p>
          ) : (
            <div className="mt-1 space-y-1.5">
              {filtered.map((a: any) => (
                <label key={a.id} className={`flex cursor-pointer items-center justify-between rounded-lg border p-2 text-sm ${agencyId === a.id ? "border-primary bg-primary/5" : ""}`}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="agency" checked={agencyId === a.id} onChange={() => setAgencyId(a.id)} />
                    <span>{a.name}</span>
                  </span>
                  <span className="font-semibold">{fcfa(a.fee)}</span>
                </label>
              ))}
            </div>
          )}
        </>
      )}

      <div className="mt-3">
        <Label className="text-xs">Adresse / point de retrait</Label>
        <Input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1" />
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg bg-accent/40 p-3 text-sm">
        <span className="text-muted-foreground">Nouveau frais de livraison</span>
        <span className="font-display text-lg font-bold">{fcfa(newFee)}</span>
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Annuler</Button>
        <Button size="sm" onClick={() => mut.mutate()} disabled={mut.isPending || (mode === "delivery" && !agencyId)}>
          {mut.isPending ? "…" : "Enregistrer"}
        </Button>
      </div>
    </Card>
  );
}

