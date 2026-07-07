import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { fcfa, dateShort } from "@/lib/format";
import {
  Printer, ArrowLeft, Package, Truck, MapPin, ShieldCheck,
  CheckCircle2, Clock, User, Phone, Wallet, CreditCard, Banknote,
  CalendarClock, Building2, Download, Share2,
} from "lucide-react";

export const Route = createFileRoute("/orders/$id/ticket")({
  head: () => ({ meta: [{ title: "Reçu de commande — AgroConnect" }] }),
  component: TicketPage,
});

function fmtDateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

function addHours(iso: string, h: number) {
  const d = new Date(iso);
  d.setHours(d.getHours() + h);
  return d.toISOString();
}

function TicketPage() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();

  const { data: order } = useQuery({
    queryKey: ["ticket-order", id],
    enabled: !!user,
    queryFn: async () => {
      const { data: ord } = await supabase.from("orders")
        .select("*, order_items(*), order_escrow(*), order_signatures(*), delivery_agencies(name, phone, region)")
        .eq("id", id).single();
      if (!ord) return null;
      const ids = [ord.buyer_id, ord.seller_id].filter(Boolean) as string[];
      const { data: profs } = await supabase.from("profiles")
        .select("id, full_name, phone, email").in("id", ids);
      const map = new Map((profs ?? []).map((p) => [p.id, p]));
      return {
        ...ord,
        buyer: map.get(ord.buyer_id) ?? null,
        seller: ord.seller_id ? map.get(ord.seller_id) ?? null : null,
      };
    },
  });

  const { data: agentProfile } = useQuery({
    queryKey: ["ticket-agent", (order as any)?.order_signatures?.find((s: any) => s.role === "agent")?.signer_id],
    enabled: !!order,
    queryFn: async () => {
      const sig = (order as any)?.order_signatures?.find((s: any) => s.role === "agent");
      if (!sig?.signer_id) return null;
      const { data } = await supabase.from("profiles")
        .select("full_name, phone").eq("id", sig.signer_id).maybeSingle();
      return data;
    },
  });

  const { data: deliveryCode } = useQuery({
    queryKey: ["ticket-delivery-code", id, user?.id],
    enabled: !!user && !!order && (order as any).buyer_id === user?.id,
    queryFn: async () => {
      const { data } = await supabase.from("order_delivery_codes")
        .select("code").eq("order_id", id).maybeSingle();
      return data?.code ?? null;
    },
  });

  const printRef = useRef<HTMLDivElement>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  async function handleDownloadPdf() {
    if (!printRef.current) return;
    setPdfBusy(true);
    try {
      const mod: any = await import("html2pdf.js");
      const html2pdf = mod.default ?? mod;
      await html2pdf()
        .set({
          margin: 10,
          filename: `recu-commande-${id.slice(0, 8).toUpperCase()}.pdf`,
          image: { type: "jpeg", quality: 0.95 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
          pagebreak: { mode: ["css", "legacy"] },
        })
        .from(printRef.current)
        .save();
    } catch (e: any) {
      toast.error("Téléchargement PDF impossible", { description: e?.message });
    } finally {
      setPdfBusy(false);
    }
  }

  async function handleShare() {
    const url = typeof window !== "undefined" ? `${window.location.origin}/orders/${id}/ticket` : "";
    const shareData = {
      title: `Reçu commande #${id.slice(0, 8).toUpperCase()} — AgroConnect`,
      text: "Voici le reçu de ma commande AgroConnect.",
      url,
    };
    try {
      if (typeof navigator !== "undefined" && (navigator as any).share) {
        await (navigator as any).share(shareData);
      } else if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        toast.success("Lien du reçu copié");
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") toast.error("Partage impossible");
    }
  }

  useEffect(() => {
    if (order && typeof window !== "undefined") {
      const h = window.location.hash;
      if (h === "#print") setTimeout(() => window.print(), 400);
      else if (h === "#download") setTimeout(() => handleDownloadPdf(), 600);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order]);

  const trackUrl = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://agroconnectcm.com";
    return `${origin}/verify/${id}`;
  }, [id]);

  if (loading) return null;
  if (!user) return <div className="container-app py-16 text-center">Connexion requise.</div>;
  if (!order) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;

  const PAID_STATUSES = ["paid","preparing","shipped","delivered_by_agent","delivered_confirmed","settled"];
  const isValid = PAID_STATUSES.includes(order.status);
  if (!isValid) {
    return (
      <div className="container-app py-16">
        <div className="mx-auto max-w-md rounded-lg border-2 border-dashed border-amber-400/60 bg-amber-50/50 p-6 text-center">
          <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-amber-600" />
          <p className="font-display text-lg font-bold">Reçu verrouillé</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Le reçu sera généré dès que la commande sera validée (paiement confirmé ou confirmation en mode livraison).
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Statut actuel : <span className="font-semibold">{order.status}</span></p>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link to="/orders/$id" params={{ id }}><ArrowLeft className="mr-1 h-4 w-4" />Retour à la commande</Link>
          </Button>
        </div>
      </div>
    );
  }

  const items = order.order_items ?? [];
  const buyer = (order as any).buyer;
  const seller = (order as any).seller;
  const agency = order.delivery_agencies;
  const esc = order.order_escrow;
  const sigs = (order.order_signatures ?? []) as any[];
  const agentSig = sigs.find((s) => s.role === "agent");
  const buyerSig = sigs.find((s) => s.role === "buyer");
  const isCod = order.payment_method === "cod";

  // Paiement : label + statut
  const paymentLabel =
    order.payment_method === "momo" ? "Mobile Money"
    : order.payment_method === "wallet" ? "Portefeuille"
    : order.payment_method === "cod" ? "Espèces à la livraison"
    : "—";
  const paymentIcon =
    order.payment_method === "momo" ? Phone
    : order.payment_method === "wallet" ? Wallet
    : order.payment_method === "cod" ? Banknote
    : CreditCard;
  const paymentPaid = order.status === "settled"
    || (!isCod && ["paid","preparing","shipped","delivered_by_agent","delivered_confirmed"].includes(order.status));
  const paymentStatus = paymentPaid
    ? { label: "Payé ✓", cls: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" }
    : isCod
    ? { label: "À payer à la livraison", cls: "bg-amber-500/15 text-amber-700 border-amber-500/30" }
    : { label: "En attente", cls: "bg-amber-500/15 text-amber-700 border-amber-500/30" };

  // ETA : selon statut
  const estimatedDelivery = order.delivered_at
    ?? (order.status === "shipped" ? addHours(order.updated_at ?? order.created_at, 6)
      : order.status === "preparing" ? addHours(order.updated_at ?? order.created_at, 24)
      : order.status === "paid" ? addHours(order.created_at, 48)
      : null);

  // Timeline étapes
  const timeline = [
    { key: "created", label: "Commande passée", date: order.created_at, done: true, icon: Package },
    { key: "paid", label: isCod ? "Commande confirmée" : "Paiement confirmé", date: order.updated_at, done: PAID_STATUSES.includes(order.status), icon: ShieldCheck },
    { key: "prepared", label: "Préparée / emballée", date: null, done: ["preparing","shipped","delivered_by_agent","delivered_confirmed","settled"].includes(order.status), icon: Package },
    { key: "shipped", label: "Expédiée", date: null, done: ["shipped","delivered_by_agent","delivered_confirmed","settled"].includes(order.status), icon: Truck },
    { key: "delivered", label: "Livrée par l'agent", date: agentSig?.signed_at ?? order.delivered_at, done: !!agentSig || ["delivered_by_agent","delivered_confirmed","settled"].includes(order.status), icon: MapPin },
    { key: "confirmed", label: "Réception confirmée", date: buyerSig?.signed_at, done: !!buyerSig || ["delivered_confirmed","settled"].includes(order.status), icon: CheckCircle2 },
    { key: "settled", label: "Réglée au vendeur", date: order.settled_at, done: order.status === "settled", icon: Wallet },
  ];

  const PayIcon = paymentIcon;

  return (
    <div className="min-h-screen bg-muted/40 print:bg-white">
      {/* Toolbar */}
      <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-2">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/orders/$id" params={{ id }}><ArrowLeft className="mr-1 h-4 w-4" />Retour</Link>
          </Button>
          <p className="hidden text-sm text-muted-foreground sm:block">Reçu de commande</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={handleShare}>
              <Share2 className="mr-1 h-4 w-4" />Partager
            </Button>
            <Button size="sm" variant="outline" onClick={handleDownloadPdf} disabled={pdfBusy}>
              <Download className="mr-1 h-4 w-4" />{pdfBusy ? "Génération…" : "PDF"}
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="mr-1 h-4 w-4" />Imprimer
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 py-6 print:px-0 print:py-0">
        <div ref={printRef} className="rounded-lg border-2 border-dashed bg-white p-6 shadow-sm print:border print:shadow-none">
          {/* Header */}
          <div className="mb-6 flex items-start justify-between gap-6 border-b pb-4">
            <div className="min-w-0">
              <p className="font-display text-2xl font-black tracking-tight text-forest">AgroConnect CM</p>
              <p className="text-xs text-muted-foreground">Reçu officiel de commande</p>
              <div className="mt-3 space-y-0.5 text-xs">
                <p><span className="text-muted-foreground">N° commande : </span><span className="font-mono font-bold">#{order.id.slice(0, 8).toUpperCase()}</span></p>
                <p><span className="text-muted-foreground">Émis le : </span>{fmtDateTime(order.created_at)}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Badge variant="outline" className={paymentStatus.cls}>
                    <PayIcon className="mr-1 h-3 w-3" />{paymentLabel} · {paymentStatus.label}
                  </Badge>
                  <Badge variant="outline">Statut : {order.status}</Badge>
                </div>
              </div>
            </div>
            <div className="shrink-0 text-center">
              <div className="rounded border-2 border-forest/20 bg-white p-2">
                <QRCodeSVG value={trackUrl} size={110} level="M" includeMargin={false} />
              </div>
              <p className="mt-1 text-[9px] uppercase tracking-widest text-muted-foreground">Suivi commande</p>
            </div>
          </div>

          {/* Parties */}
          <div className="mb-5 grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
            <InfoBlock icon={User} title="Client">
              <p className="font-semibold">{buyer?.full_name ?? "—"}</p>
              {buyer?.phone && <p>📱 {buyer.phone}</p>}
              {buyer?.email && <p className="truncate text-muted-foreground">{buyer.email}</p>}
            </InfoBlock>
            <InfoBlock icon={Building2} title="Vendeur">
              <p className="font-semibold">{seller?.full_name ?? "—"}</p>
              {seller?.phone && <p>📱 {seller.phone}</p>}
            </InfoBlock>
            <InfoBlock icon={Truck} title="Agence de livraison">
              {agency ? (
                <>
                  <p className="font-semibold">{agency.name}</p>
                  {agency.phone && <p>📱 {agency.phone}</p>}
                  {agency.region && <p className="text-muted-foreground">{agency.region}</p>}
                </>
              ) : <p className="text-muted-foreground">En attente d'attribution</p>}
            </InfoBlock>
          </div>

          {/* Lieu + ETA */}
          <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <InfoBlock icon={MapPin} title="Lieu de livraison" tone="forest">
              <p className="whitespace-pre-wrap font-medium">{order.delivery_address ?? "—"}</p>
              {order.notes && <p className="mt-1 text-muted-foreground">Note : {order.notes}</p>}
            </InfoBlock>
            <InfoBlock icon={CalendarClock} title="Délais" tone="gold">
              <p><span className="text-muted-foreground">Commande : </span>{fmtDateTime(order.created_at)}</p>
              <p>
                <span className="text-muted-foreground">Livraison {order.delivered_at ? "effectuée" : "estimée"} : </span>
                {estimatedDelivery ? fmtDateTime(estimatedDelivery) : "—"}
              </p>
              {order.settled_at && (
                <p><span className="text-muted-foreground">Règlement : </span>{fmtDateTime(order.settled_at)}</p>
              )}
            </InfoBlock>
          </div>

          {/* Items */}
          <div className="mb-4">
            <p className="mb-2 flex items-center gap-1 text-sm font-bold"><Package className="h-4 w-4" />Contenu du colis</p>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-1">Produit</th>
                  <th className="py-1 text-right">Qté</th>
                  <th className="py-1 text-right">P.U.</th>
                  <th className="py-1 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it: any) => (
                  <tr key={it.id} className="border-b">
                    <td className="py-1.5">
                      <p className="font-medium">{it.title_snapshot}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">Réf. {it.listing_id.slice(0, 8)}</p>
                    </td>
                    <td className="py-1.5 text-right">{it.quantity}</td>
                    <td className="py-1.5 text-right">{fcfa(it.unit_price_cfa)}</td>
                    <td className="py-1.5 text-right font-semibold">{fcfa(it.quantity * it.unit_price_cfa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="mb-5 ml-auto max-w-xs space-y-1 text-xs">
            <div className="flex justify-between"><span>Sous-total</span><span>{fcfa(esc?.subtotal_fcfa ?? 0)}</span></div>
            <div className="flex justify-between"><span>Livraison</span><span>{fcfa(order.delivery_fee_fcfa)}</span></div>
            {(esc?.platform_fee_fcfa ?? 0) > 0 && (
              <div className="flex justify-between text-muted-foreground"><span>Commission plateforme</span><span>{fcfa(esc!.platform_fee_fcfa)}</span></div>
            )}
            <div className="flex justify-between border-t pt-1 text-sm font-bold">
              <span>Total {isCod ? "à percevoir" : paymentPaid ? "payé" : "à payer"}</span>
              <span>{fcfa(order.total_cfa)}</span>
            </div>
          </div>

          {/* Timeline suivi */}
          <div className="mb-5">
            <p className="mb-3 flex items-center gap-1 text-sm font-bold"><Clock className="h-4 w-4" />Étapes & validations</p>
            <ol className="relative space-y-2 border-l-2 border-muted pl-4">
              {timeline.map((s) => {
                const Icon = s.icon;
                return (
                  <li key={s.key} className="relative">
                    <span className={`absolute -left-[22px] grid h-4 w-4 place-items-center rounded-full border-2 ${s.done ? "border-emerald-500 bg-emerald-500" : "border-muted bg-background"}`}>
                      {s.done && <CheckCircle2 className="h-2.5 w-2.5 text-white" />}
                    </span>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className={`text-xs ${s.done ? "font-semibold" : "text-muted-foreground"}`}>
                        <Icon className="mr-1 inline h-3 w-3" />{s.label}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground">{s.date ? fmtDateTime(s.date) : s.done ? "✓" : "en attente"}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Bloc signature livreur — reçu de remise */}
          <div className={`rounded-lg border-2 p-4 text-xs ${agentSig ? "border-emerald-500/40 bg-emerald-50/40" : "border-primary/40 bg-primary/5"}`}>
            <p className={`flex items-center gap-1 font-bold ${agentSig ? "text-emerald-700" : "text-primary"}`}>
              <ShieldCheck className="h-3.5 w-3.5" />
              {agentSig ? "Preuve de remise — livreur" : "Remise du colis"}
            </p>
            {agentSig ? (
              <div className="mt-2 space-y-1">
                <p>
                  Colis remis par <strong>{agentProfile?.full_name ?? "livreur"}</strong>
                  {agentProfile?.phone && <> (📱 {agentProfile.phone})</>}
                  {" "}le <strong>{fmtDateTime(agentSig.signed_at)}</strong>.
                </p>
                {agentSig.notes && <p className="text-muted-foreground">Note : {agentSig.notes}</p>}
                {buyerSig && (
                  <p>Réception confirmée par le client le <strong>{fmtDateTime(buyerSig.signed_at)}</strong>.</p>
                )}
                <p className="mt-2 font-mono text-[10px] text-muted-foreground">
                  Signature vérifiée · ID {agentSig.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
            ) : (
              <div className="mt-2 space-y-2">
                {deliveryCode ? (
                  <div className="rounded-md border-2 border-dashed border-primary/40 bg-white p-3 print:border-primary">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                      Votre code de livraison
                    </p>
                    <p className="mt-1 select-all font-mono text-3xl font-black tracking-[0.35em] text-forest">
                      {deliveryCode}
                    </p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Montrez ce code au livreur au moment de la remise. Ne le partagez avec personne d'autre.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 print:hidden">
                      <Button
                        type="button" size="sm" variant="outline"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(deliveryCode);
                            toast.success("Code copié");
                          } catch { toast.error("Copie impossible"); }
                        }}
                      >
                        <ShieldCheck className="mr-1 h-3.5 w-3.5" />Copier le code
                      </Button>
                      <Button
                        type="button" size="sm" variant="outline"
                        onClick={async () => {
                          const text = `Code de livraison AgroConnect : ${deliveryCode}\nCommande #${id.slice(0,8).toUpperCase()}`;
                          try {
                            if ((navigator as any).share) {
                              await (navigator as any).share({ title: "Code de livraison", text });
                            } else {
                              await navigator.clipboard.writeText(text);
                              toast.success("Code copié");
                            }
                          } catch (e: any) {
                            if (e?.name !== "AbortError") toast.error("Partage impossible");
                          }
                        }}
                      >
                        <Share2 className="mr-1 h-3.5 w-3.5" />Partager
                      </Button>
                    </div>
                  </div>
                ) : null}
                <p className="text-muted-foreground">
                  Le livreur saisit ce <strong>code à 8 chiffres</strong> dans son espace « Mes livraisons »
                  pour valider la remise et débloquer le paiement au vendeur.
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[10px] text-muted-foreground">
            <p className="flex items-center gap-1"><MapPin className="h-3 w-3" />agroconnectcm.com</p>
            <p className="font-mono">{trackUrl}</p>
          </div>
        </div>
      </div>

      <style>{`
        @media print {
          @page { margin: 12mm; size: A4; }
          body { background: white !important; }
        }
      `}</style>
    </div>
  );
}

function InfoBlock({
  icon: Icon, title, children, tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
  tone?: "forest" | "gold";
}) {
  const cls =
    tone === "forest" ? "border-forest/25 bg-forest/5"
    : tone === "gold" ? "border-gold/40 bg-gold/5"
    : "border-muted bg-muted/30";
  return (
    <div className={`rounded-lg border p-3 text-xs ${cls}`}>
      <p className="mb-1 flex items-center gap-1 font-bold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3 w-3" />{title}
      </p>
      {children}
    </div>
  );
}
