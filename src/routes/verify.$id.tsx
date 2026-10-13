import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fcfa } from "@/lib/format";
import {
  ShieldCheck, CheckCircle2, Clock, XCircle, MapPin, CreditCard, Banknote, Package,
} from "lucide-react";

export const Route = createFileRoute("/verify/$id")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Vérification de commande — AgroConnect" },
      { name: "description", content: "Vérifiez l'authenticité et l'état de paiement d'une commande AgroConnect." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VerifyPage,
});

function fmt(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

const STATUS_LABEL: Record<string, string> = {
  pending: "En attente",
  paid: "Payée",
  preparing: "En préparation",
  shipped: "Expédiée",
  delivered_by_agent: "Livrée par l'agent",
  delivered_confirmed: "Réception confirmée",
  settled: "Réglée au vendeur",
  cancelled: "Annulée",
  refunded: "Remboursée",
};

function VerifyPage() {
  const { id } = Route.useParams();
  const { data, isLoading, error, isFetching, dataUpdatedAt } = useQuery({
    queryKey: ["verify-order", id],
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const res = await fetch(`/api/public/verify-order/${id}`, { cache: "no-store" });
      const json = await res.json();
      return json as {
        ok: boolean;
        error?: string;
        order?: any;
        events?: Array<{ id: string; kind: string; actor_role: string | null; message: string | null; created_at: string }>;
        proof?: { agent: any; buyer: any };
      };
    },
  });

  return (
    <div className="container-app py-10">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Vérification publique AgroConnect
          <span className="ml-auto inline-flex items-center gap-1 text-xs">
            <span className={`h-2 w-2 rounded-full ${isFetching ? "bg-amber-500" : "bg-emerald-500"} animate-pulse`} />
            Statut en direct{dataUpdatedAt ? ` · maj ${new Date(dataUpdatedAt).toLocaleTimeString("fr-FR")}` : ""}
          </span>
        </div>

        {isLoading && (
          <div className="rounded-lg border p-6 text-center text-muted-foreground">
            Vérification en cours…
          </div>
        )}

        {!isLoading && (!data?.ok || error) && (
          <div className="rounded-lg border-2 border-dashed border-destructive/40 bg-destructive/5 p-6 text-center">
            <XCircle className="mx-auto mb-2 h-10 w-10 text-destructive" />
            <p className="font-semibold">Commande introuvable</p>
            <p className="mt-1 text-sm text-muted-foreground">
              L'identifiant <span className="font-mono">{id.slice(0, 8)}…</span> ne correspond à aucune commande valide.
            </p>
          </div>
        )}

        {!isLoading && data?.ok && data.order && (
          <div className="space-y-4">
            <div className="rounded-lg border bg-card p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    Commande
                  </p>
                  <p className="font-mono text-sm">{data.order.id}</p>
                </div>
                <StatusBadge status={data.order.status} />
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <InfoRow icon={data.order.payment_method === "cash_on_delivery" ? Banknote : CreditCard} label="Paiement">
                  <PaymentBadge order={data.order} />
                </InfoRow>
                <InfoRow icon={Package} label="Total">
                  <span className="font-semibold">{fcfa(data.order.total_cfa)}</span>
                </InfoRow>
                <InfoRow icon={Clock} label="Créée le">
                  {fmt(data.order.created_at)}
                </InfoRow>
                <InfoRow icon={MapPin} label="Livraison">
                  {data.order.delivery_address || "—"}
                </InfoRow>
              </div>
            </div>

            <div className="rounded-lg border bg-card p-6">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Clock className="h-4 w-4 text-primary" /> Suivi en direct
              </p>
              {data.events && data.events.length > 0 ? (
                <ol className="space-y-3">
                  {data.events.map((ev) => (
                    <li key={ev.id} className="flex gap-3 text-sm">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                      <div className="min-w-0">
                        <p className="font-medium">{ev.message || ev.kind}</p>
                        <p className="text-xs text-muted-foreground">
                          {fmt(ev.created_at)}{ev.actor_role ? ` · ${ev.actor_role}` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Aucun événement enregistré pour l'instant. Le statut actuel est «&nbsp;{STATUS_LABEL[data.order.status] ?? data.order.status}&nbsp;».
                </p>
              )}
            </div>

            <div className="rounded-lg border bg-card p-6">
              <p className="mb-3 text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" /> Preuve de remise
              </p>
              {data.proof?.agent || data.proof?.buyer ? (
                <ul className="space-y-2 text-sm">
                  {data.proof?.agent && (
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" />
                      <span>
                        Remise par le livreur le <strong>{fmt(data.proof.agent.signed_at)}</strong>
                        <span className="block text-xs text-muted-foreground font-mono">
                          Signature #{String(data.proof.agent.signature_id).slice(0, 8)}
                        </span>
                      </span>
                    </li>
                  )}
                  {data.proof?.buyer && (
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" />
                      <span>
                        Réception confirmée par le client le <strong>{fmt(data.proof.buyer.signed_at)}</strong>
                        <span className="block text-xs text-muted-foreground font-mono">
                          Signature #{String(data.proof.buyer.signature_id).slice(0, 8)}
                        </span>
                      </span>
                    </li>
                  )}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Aucune preuve de remise enregistrée pour l'instant.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 text-center">
              <Button asChild size="sm">
                <Link to="/orders/$id" params={{ id: data.order.id }}>Suivi détaillé (connexion requise)</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/">Retour à l'accueil</Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, children }: { icon: any; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-sm">
      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <div>{children}</div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const paid = ["paid", "preparing", "shipped", "delivered_by_agent", "delivered_confirmed", "settled"].includes(status);
  const cancelled = ["cancelled", "refunded"].includes(status);
  return (
    <Badge variant={cancelled ? "destructive" : paid ? "default" : "secondary"}>
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

function PaymentBadge({ order }: { order: any }) {
  if (order.payment_method === "cash_on_delivery") {
    const done = ["delivered_confirmed", "settled"].includes(order.status);
    return <Badge variant={done ? "default" : "secondary"}>{done ? "Payé à la livraison" : "À payer à la livraison"}</Badge>;
  }
  const paid = ["paid", "preparing", "shipped", "delivered_by_agent", "delivered_confirmed", "settled"].includes(order.status);
  return <Badge variant={paid ? "default" : "secondary"}>{paid ? "Payé" : "En attente"}</Badge>;
}
