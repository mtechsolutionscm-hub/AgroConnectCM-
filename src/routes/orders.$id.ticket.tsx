import { sanitizeColorsForCanvas } from "@/lib/pdf-colors";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { fcfa } from "@/lib/format";
import { Printer, ArrowLeft, Download, Share2 } from "lucide-react";
import Barcode from "react-barcode";

export const Route = createFileRoute("/orders/$id/ticket")({
  head: () => ({ meta: [{ title: "Reçu de commande — AgroConnect" }] }),
  component: TicketPage,
});

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric", month: "long", year: "numeric",
  });
}

function TicketPage() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();

  const { data: order } = useQuery({
    queryKey: ["ticket-order", id],
    enabled: !!user,
    queryFn: async () => {
      const { data: ord } = await supabase.from("orders")
        .select("*, order_items(*), order_escrow(*), delivery_agencies(name, phone, region)")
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
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff", onclone: (d: Document) => sanitizeColorsForCanvas(d) },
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
    try {
      if (typeof navigator !== "undefined" && (navigator as any).share) {
        await (navigator as any).share({
          title: `Reçu commande #${id.slice(0, 8).toUpperCase()} — AgroConnect`,
          text: "Voici le reçu de ma commande AgroConnect.",
          url,
        });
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

  if (loading) return null;
  if (!user) return <div className="container-app py-16 text-center">Connexion requise.</div>;
  if (!order) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;

  const items = order.order_items ?? [];
  const buyer = (order as any).buyer;
  const seller = (order as any).seller;
  const esc = order.order_escrow;
  const isCod = order.payment_method === "cod";

  const paymentLabel =
    order.payment_method === "momo" ? "Mobile Money"
    : order.payment_method === "wallet" ? "Portefeuille AgroConnect"
    : order.payment_method === "cod" ? "Espèces à la livraison"
    : "—";
  const paymentPaid = order.status === "settled"
    || (!isCod && ["paid","preparing","shipped","delivered_by_agent","delivered_confirmed"].includes(order.status));
  const dispatched = ["preparing","shipped","delivered_by_agent","delivered_confirmed","settled"].includes(order.status);

  const orderNumber = `AGC-${id.slice(0, 8).toUpperCase()}-${id.slice(-4).toUpperCase()}`;
  const subtotal = esc?.subtotal_fcfa ?? items.reduce((s: number, it: any) => s + it.quantity * it.unit_price_cfa, 0);
  const shipping = order.delivery_fee_fcfa ?? 0;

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
        <div
          ref={printRef}
          className="bg-white p-8 text-[13px] leading-relaxed text-neutral-900 shadow-sm print:shadow-none"
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
        >
          {/* Header : logo + titre orange */}
          <div className="mb-6 flex items-start justify-between gap-6 border-b border-neutral-200 pb-3">
            <div>
              <p className="text-lg font-bold tracking-tight text-forest">
                AgroConnect<span className="text-gold">.cm</span>
              </p>
              <p className="text-[11px] text-neutral-500">agroconnectcm.com</p>
            </div>
            <p className="text-[11px] text-neutral-500">
              {new Date().toLocaleDateString("fr-FR")}
              &nbsp;·&nbsp; AgroConnect — Reçu commande {orderNumber}
            </p>
          </div>

          {/* Titre + lien */}
          <div className="mb-6 text-center">
            <h1 className="text-[20px] font-bold text-[#c45500]">
              Récapitulatif final pour la commande #{orderNumber}
            </h1>
            <button
              type="button"
              onClick={() => window.print()}
              className="mt-1 text-[12px] text-[#0066c0] underline print:hidden"
            >
              Imprimez cette page pour vos archives.
            </button>
          </div>

          {/* Meta */}
          <div className="mb-6 text-[13px]">
            <p><strong>Commande passée :</strong> {fmtDate(order.created_at)}</p>
            <p><strong>Numéro de commande AgroConnect :</strong> {orderNumber}</p>
            <p><strong>Total de la commande :</strong> {fcfa(order.total_cfa)}</p>
          </div>

          {/* Dispatch */}
          <h2 className="mb-3 text-center text-[15px] font-bold">
            {dispatched
              ? `Expédiée le ${fmtDate(order.updated_at ?? order.created_at)}`
              : paymentPaid
              ? "Commande confirmée — préparation en cours"
              : isCod
              ? "Commande confirmée — paiement à la livraison"
              : "En attente de paiement"}
          </h2>

          {/* Items ordered */}
          <div className="mb-6">
            <div className="flex items-baseline justify-between border-b border-neutral-200 pb-1">
              <p className="text-[14px] font-bold">Articles commandés</p>
              <p className="text-[14px] font-bold">Prix</p>
            </div>
            {items.map((it: any) => (
              <div key={it.id} className="flex items-start justify-between gap-4 border-b border-neutral-100 py-2">
                <div className="min-w-0">
                  <p>
                    <strong>{it.quantity}</strong> × <em>{it.title_snapshot}</em>
                  </p>
                  {seller?.full_name && (
                    <p className="text-[12px] text-neutral-600">
                      Vendu par : {seller.full_name}
                    </p>
                  )}
                  <p className="text-[11px] text-neutral-500">
                    Réf. {it.listing_id.slice(0, 8).toUpperCase()}
                  </p>
                </div>
                <p className="whitespace-nowrap">{fcfa(it.quantity * it.unit_price_cfa)}</p>
              </div>
            ))}
          </div>

          {/* Delivery address */}
          <div className="mb-5">
            <p className="mb-1 text-[14px] font-bold">Adresse de livraison :</p>
            <div className="pl-1 text-[13px]">
              <p>{buyer?.full_name ?? "—"}</p>
              <p className="whitespace-pre-wrap">{order.delivery_address ?? "—"}</p>
              {buyer?.phone && <p>Tél : {buyer.phone}</p>}
            </div>
          </div>

          {/* Delivery option */}
          <div className="mb-6">
            <p className="mb-1 text-[14px] font-bold">Mode de livraison :</p>
            <p className="pl-1">
              {order.delivery_agencies?.name
                ? `Livraison via ${order.delivery_agencies.name}${order.delivery_agencies.region ? ` (${order.delivery_agencies.region})` : ""}`
                : "Livraison standard AgroConnect"}
            </p>
            {order.notes && (
              <p className="pl-1 text-[12px] text-neutral-600">Note : {order.notes}</p>
            )}
          </div>

          {/* Payment information — 2 columns */}
          <h2 className="mb-3 text-center text-[15px] font-bold">Informations de paiement</h2>
          <div className="mb-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <p className="text-[14px] font-bold">Mode de paiement :</p>
              <p className="pl-1">{paymentLabel}</p>
              <p className="pl-1 text-[12px] text-neutral-600">
                Statut : {paymentPaid ? "Payé" : isCod ? "À payer à la livraison" : "En attente"}
              </p>

              <p className="mt-3 text-[14px] font-bold">Adresse de facturation :</p>
              <div className="pl-1">
                <p>{buyer?.full_name ?? "—"}</p>
                <p className="whitespace-pre-wrap">{order.delivery_address ?? "—"}</p>
                {buyer?.email && <p>{buyer.email}</p>}
              </div>
            </div>

            <div>
              <table className="w-full text-[13px]">
                <tbody>
                  <tr>
                    <td className="py-0.5 text-right pr-4">Sous-total articles :</td>
                    <td className="py-0.5 text-right">{fcfa(subtotal)}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 text-right pr-4">Livraison :</td>
                    <td className="py-0.5 text-right">{fcfa(shipping)}</td>
                  </tr>
                  {(esc?.platform_fee_fcfa ?? 0) > 0 && (
                    <tr className="text-neutral-600">
                      <td className="py-0.5 text-right pr-4">Commission plateforme :</td>
                      <td className="py-0.5 text-right">{fcfa(esc!.platform_fee_fcfa)}</td>
                    </tr>
                  )}
                  <tr>
                    <td className="pt-1 text-right pr-4">
                      <span className="border-t border-neutral-400 pt-0.5">Total :</span>
                    </td>
                    <td className="pt-1 text-right">
                      <span className="border-t border-neutral-400 pt-0.5">{fcfa(subtotal + shipping)}</span>
                    </td>
                  </tr>
                  <tr className="text-[14px] font-bold text-[#b12704]">
                    <td className="pt-2 text-right pr-4">Total général :</td>
                    <td className="pt-2 text-right">{fcfa(order.total_cfa)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Code-barres commande */}
          <div className="mt-6 flex flex-col items-center gap-1 border-t border-neutral-200 pt-4">
            <Barcode
              value={orderNumber}
              format="CODE128"
              height={54}
              width={1.6}
              fontSize={12}
              margin={0}
              displayValue
              background="#ffffff"
              lineColor="#111111"
            />
            <p className="text-[10px] uppercase tracking-widest text-neutral-500">
              Référence commande — scan par le livreur / entrepôt
            </p>
          </div>

          {/* Footer */}
          <div className="border-t border-neutral-200 pt-3 text-center text-[12px] text-neutral-600">
            <p>
              Pour consulter le statut de votre commande, revenez à{" "}
              <span className="text-[#0066c0] underline">Suivi de commande</span>.
            </p>
            <p className="mt-1">
              <strong>Remarque :</strong> ce reçu ne tient pas lieu de facture fiscale.
            </p>
            <p className="mt-3 text-[11px] text-neutral-500">
              Conditions d'utilisation · Confidentialité · Mentions légales &nbsp;
              © 2024–{new Date().getFullYear()} AgroConnect CM et affiliés.
            </p>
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
