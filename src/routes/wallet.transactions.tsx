import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { fcfa, dateShort } from "@/lib/format";
import {
  ArrowDownLeft, ArrowUpRight, Copy, ExternalLink, Search,
  Smartphone, Wallet as WalletIcon, RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/wallet/transactions")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Suivi des transactions — AgroConnect" },
      { name: "description", content: "Historique complet de vos transactions portefeuille, avec références commande et Mobile Money." },
    ],
  }),
  component: TxTrackingPage,
});

type Tx = {
  id: string;
  wallet_id: string;
  direction: "credit" | "debit";
  amount_fcfa: number;
  category: string;
  status: string;
  description: string | null;
  provider: string | null;
  provider_ref: string | null;
  related_order_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

const CAT_LABEL: Record<string, string> = {
  sale: "Vente", purchase: "Achat",
  savings_deposit: "Dépôt épargne", savings_withdraw: "Retrait épargne",
  transfer_in: "Transfert entrant", transfer_out: "Transfert sortant",
  topup: "Recharge MoMo", payout: "Retrait MoMo",
  adjustment: "Ajustement", fee: "Frais",
  commission: "Commission", commission_owed: "Commission due",
  commission_refund: "Annulation commission",
  delivery_fee: "Livraison", escrow_hold: "Escrow (dépôt)",
  escrow_release: "Escrow (règlement)", refund: "Remboursement",
  points_redeem: "Conversion points",
  coop_contribution: "Cotisation coop.", coop_distribution: "Distribution coop.",
};

const STATUS_META: Record<string, { label: string; className: string }> = {
  pending:   { label: "En attente",  className: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  completed: { label: "Confirmée",   className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  failed:    { label: "Échouée",     className: "bg-red-500/15 text-red-700 dark:text-red-300" },
  cancelled: { label: "Annulée",     className: "bg-muted text-muted-foreground" },
};

const CHANNEL_LABEL: Record<string, string> = {
  "cm.mtn": "MTN MoMo",
  "cm.orange": "Orange Money",
};

function TxTrackingPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dirFilter, setDirFilter] = useState<string>("all");

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: walletIds = [] } = useQuery({
    queryKey: ["my-wallet-ids", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("wallets").select("id")
        .eq("owner_kind", "user").eq("owner_id", user!.id);
      return (data ?? []).map((w) => w.id as string);
    },
  });

  const { data: txs = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["wallet-tx-tracking", walletIds.join(",")],
    enabled: walletIds.length > 0,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wallet_transactions")
        .select("id, wallet_id, direction, amount_fcfa, category, status, description, provider, provider_ref, related_order_id, metadata, created_at")
        .in("wallet_id", walletIds)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Tx[];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txs.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (dirFilter !== "all" && t.direction !== dirFilter) return false;
      if (!q) return true;
      return [
        t.description ?? "", t.provider_ref ?? "", t.related_order_id ?? "",
        t.category, CAT_LABEL[t.category] ?? "",
      ].some((s) => s.toLowerCase().includes(q));
    });
  }, [txs, search, statusFilter, dirFilter]);

  if (!user) return null;

  const counts = {
    all: txs.length,
    pending: txs.filter((t) => t.status === "pending").length,
    completed: txs.filter((t) => t.status === "completed").length,
    failed: txs.filter((t) => t.status === "failed" || t.status === "cancelled").length,
  };

  return (
    <div className="container-app py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Suivi des transactions</h1>
          <p className="text-sm text-muted-foreground">
            Historique complet avec références commande et Mobile Money.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to="/wallet"><WalletIcon className="mr-1 h-4 w-4" />Portefeuille</Link>
          </Button>
        </div>
      </header>

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <StatBox label="Total" value={counts.all} />
        <StatBox label="En attente" value={counts.pending} tone="amber" />
        <StatBox label="Confirmées" value={counts.completed} tone="emerald" />
        <StatBox label="Échouées" value={counts.failed} tone="red" />
      </div>

      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Chercher (référence, description, ID commande)…" className="pl-9" />
        </div>
        <Select value={dirFilter} onValueChange={setDirFilter}>
          <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous sens</SelectItem>
            <SelectItem value="credit">Entrées</SelectItem>
            <SelectItem value="debit">Sorties</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous statuts</SelectItem>
            <SelectItem value="pending">En attente</SelectItem>
            <SelectItem value="completed">Confirmées</SelectItem>
            <SelectItem value="failed">Échouées</SelectItem>
            <SelectItem value="cancelled">Annulées</SelectItem>
          </SelectContent>
        </Select>
      </Card>

      {isLoading ? (
        <Card className="p-6 text-sm text-muted-foreground">Chargement…</Card>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Aucune transaction</Card>
      ) : (
        <Card className="divide-y">
          {filtered.map((t) => <TxRow key={t.id} tx={t} />)}
        </Card>
      )}
    </div>
  );
}

function StatBox({ label, value, tone = "default" }: { label: string; value: number; tone?: "default" | "amber" | "emerald" | "red" }) {
  const toneMap = {
    default: "text-foreground",
    amber: "text-amber-700 dark:text-amber-300",
    emerald: "text-emerald-700 dark:text-emerald-300",
    red: "text-red-700 dark:text-red-300",
  } as const;
  return (
    <Card className="p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 font-display text-2xl font-bold ${toneMap[tone]}`}>{value}</p>
    </Card>
  );
}

function TxRow({ tx }: { tx: Tx }) {
  const isCredit = tx.direction === "credit";
  const status = STATUS_META[tx.status] ?? { label: tx.status, className: "bg-muted text-muted-foreground" };
  const meta = (tx.metadata ?? {}) as Record<string, any>;
  const channel: string | undefined = meta.channel;
  const trxRef: string | undefined = meta.trx_ref;
  const orderShort = tx.related_order_id ? tx.related_order_id.slice(0, 8) : null;

  const copy = (v: string, label: string) => {
    navigator.clipboard.writeText(v).then(
      () => toast.success(`${label} copié`),
      () => toast.error("Copie impossible"),
    );
  };

  return (
    <div className="grid gap-3 px-4 py-3 sm:grid-cols-[auto_1fr_auto] sm:items-center">
      <div className={`grid h-9 w-9 place-items-center rounded-full ${isCredit ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-red-500/15 text-red-700 dark:text-red-300"}`}>
        {isCredit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium">
            {CAT_LABEL[tx.category] ?? tx.category}
            {tx.description ? <span className="text-muted-foreground"> — {tx.description}</span> : null}
          </p>
          <Badge className={status.className}>{status.label}</Badge>
          {tx.provider === "notchpay" && (
            <Badge variant="outline"><Smartphone className="mr-1 h-3 w-3" />NotchPay</Badge>
          )}
          {channel && CHANNEL_LABEL[channel] && (
            <Badge variant="outline">{CHANNEL_LABEL[channel]}</Badge>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{dateShort(tx.created_at)}</span>

          {orderShort && (
            <span className="inline-flex items-center gap-1">
              Commande&nbsp;
              <Link to="/orders/$id" params={{ id: tx.related_order_id! }}
                className="inline-flex items-center gap-1 font-mono text-primary hover:underline">
                #{orderShort} <ExternalLink className="h-3 w-3" />
              </Link>
            </span>
          )}

          {tx.provider_ref && (
            <button type="button"
              onClick={() => copy(tx.provider_ref!, "Référence interne")}
              className="inline-flex items-center gap-1 font-mono hover:text-foreground">
              ref: {tx.provider_ref} <Copy className="h-3 w-3" />
            </button>
          )}

          {trxRef && (
            <button type="button"
              onClick={() => copy(trxRef, "trx_ref NotchPay")}
              className="inline-flex items-center gap-1 font-mono hover:text-foreground">
              trx: {trxRef} <Copy className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className={`text-right font-semibold ${isCredit ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
        {isCredit ? "+" : "−"}{fcfa(Number(tx.amount_fcfa))}
      </div>
    </div>
  );
}
