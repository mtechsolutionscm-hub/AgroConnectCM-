import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { fcfa, dateShort } from "@/lib/format";
import { Printer, ArrowLeft, Package, Truck, MapPin, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/orders/$id/ticket")({
  head: () => ({ meta: [{ title: "Bon d'emballage — AgroConnect" }] }),
  component: TicketPage,
});

function TicketPage() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();

  const { data: order } = useQuery({
    queryKey: ["ticket-order", id],
    enabled: !!user,
    queryFn: async () => {
      const { data: ord } = await supabase.from("orders")
        .select("*, order_items(*), order_escrow(*), delivery_agencies(name, phone)")
        .eq("id", id).single();
      if (!ord) return null;
      const ids = [ord.buyer_id, ord.seller_id].filter(Boolean) as string[];
      const { data: profs } = await supabase.from("profiles")
        .select("id, full_name, phone").in("id", ids);
      const map = new Map((profs ?? []).map((p) => [p.id, p]));
      return { ...ord, buyer: map.get(ord.buyer_id) ?? null, seller: ord.seller_id ? map.get(ord.seller_id) ?? null : null };
    },
  });

  // Auto-print when the page opens from the print link
  useEffect(() => {
    if (order && typeof window !== "undefined" && window.location.hash === "#print") {
      setTimeout(() => window.print(), 400);
    }
  }, [order]);

  if (loading) return null;
  if (!user) return <div className="container-app py-16 text-center">Connexion requise.</div>;
  if (!order) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;

  // Ticket only valid after payment / order confirmation.
  const PAID_STATUSES = ["paid","preparing","shipped","delivered_by_agent","delivered_confirmed","settled"];
  const isPaid = PAID_STATUSES.includes(order.status);
  if (!isPaid) {
    return (
      <div className="container-app py-16">
        <div className="mx-auto max-w-md rounded-lg border-2 border-dashed border-amber-400/60 bg-amber-50/50 p-6 text-center">
          <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-amber-600" />
          <p className="font-display text-lg font-bold">Ticket verrouillé</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Le bon d'emballage sera généré dès que le paiement de la commande sera confirmé.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Statut actuel : <span className="font-semibold">{order.status}</span></p>
          <Button asChild variant="outline" size="sm" className="mt-4">
            <Link to="/orders/$id" params={{ id }}><ArrowLeft className="mr-1 h-4 w-4" />Retour à la commande</Link>
          </Button>
        </div>
      </div>
    );
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "https://agroconnectcm.com";
  const trackUrl = `${origin}/track?order=${order.id}`;
  const items = order.order_items ?? [];
  const buyer = (order as any).buyer;
  const seller = (order as any).seller;
  const agency = order.delivery_agencies;

  return (
    <div className="min-h-screen bg-muted/40 print:bg-white">
      {/* Toolbar — hidden on print */}
      <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/orders/$id" params={{ id }}><ArrowLeft className="mr-1 h-4 w-4" />Retour</Link>
          </Button>
          <p className="text-sm text-muted-foreground">Bon d'emballage / Reçu</p>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="mr-1 h-4 w-4" />Imprimer
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 py-6 print:px-0 print:py-0">
        <div className="rounded-lg border-2 border-dashed bg-white p-6 shadow-sm print:border print:shadow-none">
          {/* Header */}
          <div className="mb-6 flex items-start justify-between gap-6 border-b pb-4">
            <div>
              <p className="font-display text-2xl font-black tracking-tight">AgroConnect</p>
              <p className="text-xs text-muted-foreground">Bon d'emballage & Reçu</p>
              <p className="mt-3 text-xs">
                <span className="text-muted-foreground">N° commande : </span>
                <span className="font-mono font-bold">#{order.id.slice(0, 8).toUpperCase()}</span>
              </p>
              <p className="text-xs">
                <span className="text-muted-foreground">Date : </span>
                {dateShort(order.created_at)}
              </p>
              <p className="text-xs">
                <span className="text-muted-foreground">Statut : </span>
                <span className="font-semibold">{order.status}</span>
              </p>
            </div>
            <div className="shrink-0 text-center">
              <div className="rounded border bg-white p-2">
                <QRCodeSVG value={trackUrl} size={120} level="M" includeMargin={false} />
              </div>
              <p className="mt-1 text-[9px] uppercase tracking-widest text-muted-foreground">Scanner pour suivre</p>
            </div>
          </div>

          {/* Parties */}
          <div className="mb-6 grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="mb-1 font-bold uppercase text-muted-foreground">Vendeur</p>
              <p className="font-semibold">{seller?.full_name ?? "—"}</p>
              {seller?.phone && <p>Tél. {seller.phone}</p>}
            </div>
            <div>
              <p className="mb-1 font-bold uppercase text-muted-foreground">Destinataire</p>
              <p className="font-semibold">{buyer?.full_name ?? "—"}</p>
              {buyer?.phone && <p>Tél. {buyer.phone}</p>}
              <p className="mt-1">{order.delivery_address}</p>
            </div>
          </div>

          {/* Livraison */}
          {agency && (
            <div className="mb-4 rounded bg-muted/50 p-3 text-xs">
              <p className="flex items-center gap-1 font-bold"><Truck className="h-3 w-3" />Transporteur</p>
              <p>{agency.name}{agency.phone ? ` · ${agency.phone}` : ""}</p>
            </div>
          )}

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
                      <p className="font-mono text-[10px] text-muted-foreground">ID {it.listing_id.slice(0, 8)}</p>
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
          <div className="mb-4 ml-auto max-w-xs space-y-1 text-xs">
            <div className="flex justify-between"><span>Sous-total</span><span>{fcfa((order.order_escrow?.subtotal_fcfa ?? 0))}</span></div>
            <div className="flex justify-between"><span>Livraison</span><span>{fcfa(order.delivery_fee_fcfa)}</span></div>
            <div className="flex justify-between border-t pt-1 text-sm font-bold">
              <span>Total {order.payment_method === "cod" ? "à percevoir" : "payé"}</span>
              <span>{fcfa(order.total_cfa)}</span>
            </div>
            <p className="text-[10px] uppercase text-muted-foreground">
              Paiement : {order.payment_method === "momo" ? "Mobile Money" : order.payment_method === "wallet" ? "Portefeuille" : "Espèces à la livraison"}
            </p>
          </div>

          {/* Delivery code notice */}
          <div className="rounded border-2 border-dashed border-primary/40 bg-primary/5 p-3 text-xs">
            <p className="flex items-center gap-1 font-bold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" />Remise du colis
            </p>
            <p className="mt-1 text-muted-foreground">
              L'acheteur communiquera son <strong>code de livraison à 8 chiffres</strong> (visible dans son
              application) au moment de la remise. Le livreur saisit ce code dans son espace
              « Mes livraisons » pour valider la livraison et débloquer le paiement au vendeur.
            </p>
          </div>

          {/* Footer */}
          <div className="mt-6 flex items-center justify-between border-t pt-3 text-[10px] text-muted-foreground">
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
