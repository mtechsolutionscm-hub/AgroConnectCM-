import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { dateShort } from "@/lib/format";
import {
  FileText, Package, Truck, CheckCircle2, ShieldCheck,
  Wallet, XCircle, AlertTriangle, UserCheck, Paperclip, Image as ImageIcon,
} from "lucide-react";

type OrderEvent = {
  id: string;
  order_id: string;
  kind: string;
  actor_id: string | null;
  actor_role: string | null;
  message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

const KIND_META: Record<string, { icon: React.ComponentType<{ className?: string }>; label: string; color: string }> = {
  order_created: { icon: FileText, label: "Commande créée", color: "bg-blue-500/15 text-blue-700" },
  status_paid: { icon: Wallet, label: "Paiement confirmé", color: "bg-emerald-500/15 text-emerald-700" },
  status_preparing: { icon: Package, label: "Préparation", color: "bg-indigo-500/15 text-indigo-700" },
  status_shipped: { icon: Truck, label: "Expédiée", color: "bg-indigo-500/15 text-indigo-700" },
  status_delivered_by_agent: { icon: Truck, label: "Livrée par l'agent", color: "bg-emerald-500/15 text-emerald-700" },
  status_delivered_confirmed: { icon: CheckCircle2, label: "Réception confirmée", color: "bg-emerald-500/15 text-emerald-700" },
  status_settled: { icon: ShieldCheck, label: "Règlement vendeur", color: "bg-emerald-600/20 text-emerald-800" },
  status_cancelled: { icon: XCircle, label: "Annulée", color: "bg-red-500/15 text-red-700" },
  status_refunded: { icon: XCircle, label: "Remboursée", color: "bg-red-500/15 text-red-700" },
  signed_by_agent: { icon: UserCheck, label: "Signature livreur", color: "bg-primary/10 text-primary" },
  signed_by_buyer: { icon: UserCheck, label: "Signature acheteur", color: "bg-primary/10 text-primary" },
  agency_assigned: { icon: Truck, label: "Agence assignée", color: "bg-blue-500/15 text-blue-700" },
};

function metaFor(kind: string) {
  return KIND_META[kind] ?? { icon: AlertTriangle, label: kind, color: "bg-muted text-muted-foreground" };
}

export function OrderEventsTimeline({ orderId }: { orderId: string }) {
  const qc = useQueryClient();
  const { data: events = [] } = useQuery({
    queryKey: ["order-events", orderId],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data } = await supabase
        .from("order_events")
        .select("id, order_id, kind, actor_id, actor_role, message, metadata, created_at")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true });
      return (data ?? []) as OrderEvent[];
    },
  });

  useEffect(() => {
    const channel = supabase.channel(`order-events-${orderId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_events", filter: `order_id=eq.${orderId}` },
        () => qc.invalidateQueries({ queryKey: ["order-events", orderId] }))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orderId, qc]);

  return (
    <Card className="p-5">
      <h2 className="mb-3 flex items-center gap-2 font-semibold">
        <ShieldCheck className="h-4 w-4 text-primary" />
        Journal des preuves ({events.length})
      </h2>
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun événement enregistré pour le moment.</p>
      ) : (
        <ol className="relative space-y-4 border-l-2 border-muted pl-5">
          {events.map((ev) => {
            const m = metaFor(ev.kind);
            const Icon = m.icon;
            return (
              <li key={ev.id} className="relative">
                <span className="absolute -left-[27px] grid h-5 w-5 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground">
                  <Icon className="h-3 w-3" />
                </span>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge className={m.color}>{m.label}</Badge>
                    {ev.actor_role && (
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {ev.actor_role}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">{dateShort(ev.created_at)}</span>
                </div>
                {ev.message && <p className="mt-1 text-sm">{ev.message}</p>}
                {(() => {
                  const meta = (ev.metadata ?? {}) as Record<string, unknown>;
                  const proof = typeof meta.proof_url === "string" ? meta.proof_url : null;
                  const notes = typeof meta.notes === "string" ? meta.notes : null;
                  return (
                    <>
                      {notes && <p className="mt-1 text-xs italic text-muted-foreground">« {notes} »</p>}
                      {proof && <ProofPreview value={proof} timestamp={ev.created_at} />}
                    </>
                  );
                })()}
                {ev.actor_id && (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Acteur : <span className="font-mono">{ev.actor_id.slice(0, 8)}</span>
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function ProofPreview({ value, timestamp }: { value: string; timestamp: string }) {
  const isHttp = /^https?:\/\//i.test(value);
  const [url, setUrl] = useState<string | null>(isHttp ? value : null);

  useEffect(() => {
    if (isHttp) return;
    let alive = true;
    supabase.storage.from("delivery-proofs").createSignedUrl(value, 3600).then(({ data }) => {
      if (alive && data?.signedUrl) setUrl(data.signedUrl);
    });
    return () => { alive = false; };
  }, [value, isHttp]);

  const isImage = /\.(png|jpe?g|webp|gif|heic|avif)(\?|$)/i.test(value);
  const isPdf = /\.pdf(\?|$)/i.test(value);
  const ts = new Date(timestamp).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="mt-2 rounded-lg border bg-muted/30 p-2">
      <div className="mb-1 flex items-center gap-2 text-[11px] text-muted-foreground">
        <Paperclip className="h-3 w-3" />
        <span>Preuve de remise · {ts}</span>
      </div>
      {url && isImage ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="block">
          <img src={url} alt="Preuve de remise"
            className="max-h-48 w-auto rounded border object-contain" loading="lazy" />
        </a>
      ) : url ? (
        <a href={url} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-primary underline">
          {isPdf ? <FileText className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
          Ouvrir le document
        </a>
      ) : (
        <span className="text-xs text-muted-foreground">Chargement de la preuve…</span>
      )}
    </div>
  );
}
