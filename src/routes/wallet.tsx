import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import { fcfa, dateShort } from "@/lib/format";
import {
  Wallet as WalletIcon, PiggyBank, TrendingUp, ArrowDownLeft, ArrowUpRight,
  ArrowLeftRight, Users, User as UserIcon, Plus, Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { chargeNotchpayTopup } from "@/lib/notchpay.functions";
import { redeemPoints } from "@/lib/checkout.functions";
import { requestPayout } from "@/lib/wallet-payout.functions";


import { RedirectRoles } from "@/components/redirect-roles";

export const Route = createFileRoute("/wallet")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Portefeuille — AgroConnect" }] }),
  component: () => <RedirectRoles roles={["admin"]} to="/admin"><WalletPage /></RedirectRoles>,
});

type OwnerKind = "user" | "cooperative";
type WalletKind = "sales" | "savings" | "general";
type Direction = "credit" | "debit";
type Category =
  | "sale" | "purchase" | "savings_deposit" | "savings_withdraw"
  | "transfer_in" | "transfer_out" | "topup" | "payout" | "adjustment" | "fee";

type Wallet = {
  id: string;
  owner_kind: OwnerKind;
  owner_id: string;
  kind: WalletKind;
  balance_fcfa: number;
  currency: string;
  label: string | null;
};

type Tx = {
  id: string;
  wallet_id: string;
  direction: Direction;
  amount_fcfa: number;
  category: Category;
  status: string;
  description: string | null;
  created_at: string;
};

const KIND_META: Record<WalletKind, { label: string; icon: typeof WalletIcon; color: string }> = {
  general: { label: "Portefeuille", icon: WalletIcon, color: "bg-primary/15 text-primary" },
  sales: { label: "Ventes", icon: TrendingUp, color: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  savings: { label: "Épargne", icon: PiggyBank, color: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
};

const CAT_LABEL: Record<Category, string> = {
  sale: "Vente", purchase: "Achat",
  savings_deposit: "Dépôt épargne", savings_withdraw: "Retrait épargne",
  transfer_in: "Transfert entrant", transfer_out: "Transfert sortant",
  topup: "Recharge", payout: "Retrait", adjustment: "Ajustement", fee: "Frais",
};

function WalletPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [ownerFilter, setOwnerFilter] = useState<string>("me"); // "me" | coopId

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  // My cooperative memberships (for scope switcher)
  const { data: coops = [] } = useQuery({
    queryKey: ["my-coops", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [mem, owned] = await Promise.all([
        supabase.from("cooperative_members").select("cooperative_id, cooperatives(id,name)").eq("user_id", user!.id),
        supabase.from("cooperatives").select("id,name").eq("owner_id", user!.id),
      ]);
      const list: { id: string; name: string }[] = [];
      (mem.data ?? []).forEach((r: any) => {
        if (r.cooperatives) list.push({ id: r.cooperatives.id, name: r.cooperatives.name });
      });
      (owned.data ?? []).forEach((r: any) => list.push({ id: r.id, name: r.name }));
      const seen = new Set<string>();
      return list.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
    },
  });

  const { data: wallets = [], isLoading: wLoading } = useQuery({
    queryKey: ["wallets", user?.id, ownerFilter],
    enabled: !!user,
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      let q = supabase.from("wallets").select("*");
      if (ownerFilter === "me") q = q.eq("owner_kind", "user").eq("owner_id", user!.id);
      else q = q.eq("owner_kind", "cooperative").eq("owner_id", ownerFilter);
      const { data, error } = await q.order("kind");
      if (error) throw error;
      return (data ?? []) as Wallet[];
    },
  });

  const walletIds = useMemo(() => wallets.map((w) => w.id), [wallets]);

  const { data: txs = [] } = useQuery({
    queryKey: ["wallet-txs", walletIds.join(",")],
    enabled: walletIds.length > 0,
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wallet_transactions")
        .select("*")
        .in("wallet_id", walletIds)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as Tx[];
    },
  });

  const total = wallets.reduce((s, w) => s + Number(w.balance_fcfa), 0);

  if (!user) return null;

  return (
    <div className="container-app py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Portefeuille</h1>
          <p className="text-sm text-muted-foreground">
            Gérez vos ventes, votre épargne et vos transferts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={ownerFilter} onValueChange={setOwnerFilter}>
            <SelectTrigger className="w-[240px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="me">
                <span className="inline-flex items-center gap-2"><UserIcon className="h-4 w-4" /> Mes portefeuilles</span>
              </SelectItem>
              {coops.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className="inline-flex items-center gap-2"><Users className="h-4 w-4" /> {c.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      <Card className="mb-6 p-6">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Solde total</p>
        <p className="mt-1 font-display text-4xl font-bold">{fcfa(total)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {ownerFilter === "me" ? "Personnel" : coops.find((c) => c.id === ownerFilter)?.name ?? "Coopérative"}
        </p>
      </Card>

      {ownerFilter === "me" && <PointsCard userId={user.id} />}

      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        {wLoading && Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="h-40 animate-pulse bg-muted/30" />
        ))}
        {wallets.map((w) => (
          <WalletCard
            key={w.id}
            wallet={w}
            wallets={wallets}
            onChange={() => {
              qc.invalidateQueries({ queryKey: ["wallets"] });
              qc.invalidateQueries({ queryKey: ["wallet-txs"] });
            }}
          />
        ))}
        {!wLoading && wallets.length === 0 && (
          <Card className="p-6 sm:col-span-3">
            <p className="text-sm text-muted-foreground">Aucun portefeuille disponible pour ce compte.</p>
          </Card>
        )}
      </section>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">Opérations récentes</h2>
        <Button asChild variant="outline" size="sm">
          <a href="/wallet/transactions">Suivi détaillé →</a>
        </Button>
      </div>
      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">Toutes les opérations</TabsTrigger>
          <TabsTrigger value="in">Entrées</TabsTrigger>
          <TabsTrigger value="out">Sorties</TabsTrigger>
        </TabsList>
        <TabsContent value="all" className="mt-4"><TxList txs={txs} wallets={wallets} /></TabsContent>
        <TabsContent value="in" className="mt-4"><TxList txs={txs.filter((t) => t.direction === "credit")} wallets={wallets} /></TabsContent>
        <TabsContent value="out" className="mt-4"><TxList txs={txs.filter((t) => t.direction === "debit")} wallets={wallets} /></TabsContent>
      </Tabs>

    </div>
  );
}

function WalletCard({
  wallet, wallets, onChange,
}: { wallet: Wallet; wallets: Wallet[]; onChange: () => void }) {
  const m = KIND_META[wallet.kind];
  const Icon = m.icon;

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <Badge className={m.color}><Icon className="mr-1 h-3 w-3" aria-hidden="true" />{m.label}</Badge>
        <span className="text-xs text-muted-foreground">{wallet.currency}</span>
      </div>
      <p className="font-display text-2xl font-bold">{fcfa(Number(wallet.balance_fcfa))}</p>
      <p className="mt-1 text-xs text-muted-foreground">{wallet.label ?? m.label}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <NotchpayTopupButton wallet={wallet} />
        <PayoutRequestButton wallet={wallet} />
        <TxDialog wallet={wallet} defaultDirection="credit" onDone={onChange}
          trigger={<Button size="sm" variant="outline"><ArrowDownLeft className="mr-1 h-4 w-4" />Dépôt</Button>} />
        <TxDialog wallet={wallet} defaultDirection="debit" onDone={onChange}
          trigger={<Button size="sm" variant="outline"><ArrowUpRight className="mr-1 h-4 w-4" />Retrait</Button>} />
        <TransferDialog fromWallet={wallet} wallets={wallets} onDone={onChange}
          trigger={<Button size="sm" variant="secondary"><ArrowLeftRight className="mr-1 h-4 w-4" />Transfert</Button>} />
      </div>
    </Card>
  );
}

function PayoutRequestButton({ wallet }: { wallet: Wallet }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [channel, setChannel] = useState<"cm.mtn" | "cm.orange">("cm.mtn");
  const [phone, setPhone] = useState("");
  const qc = useQueryClient();
  const requestFn = useServerFn(requestPayout);

  const mut = useMutation({
    mutationFn: async () => {
      const amt = Math.round(Number(amount));
      if (!amt || amt <= 0) throw new Error("Montant invalide");
      if (amt > Number(wallet.balance_fcfa)) throw new Error("Solde insuffisant");
      if (!/^\+?\d{8,15}$/.test(phone.replace(/\s+/g, ""))) throw new Error("Numéro invalide");
      return requestFn({ data: { wallet_id: wallet.id, amount_fcfa: amt, channel, phone } });
    },
    onSuccess: (res: any) => {
      toast.success(res?.message ?? "Demande envoyée");
      setOpen(false); setAmount(""); setPhone("");
      qc.invalidateQueries({ queryKey: ["wallets"] });
      qc.invalidateQueries({ queryKey: ["wtx"] });
      qc.invalidateQueries({ queryKey: ["wallet-txs"] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
      qc.invalidateQueries({ queryKey: ["wallets"] });
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Smartphone className="mr-1 h-4 w-4" />Retrait MoMo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Retirer sur Mobile Money</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Solde disponible : <strong>{fcfa(Number(wallet.balance_fcfa))}</strong>.
            Moins de 5 000 FCFA : envoi immédiat sur MTN MoMo ou Orange Money. Au-delà, validation rapide par l'équipe.
          </p>
          <div>
            <Label>Montant (FCFA)</Label>
            <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <Label>Opérateur</Label>
            <Select value={channel} onValueChange={(v) => setChannel(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cm.mtn">MTN Mobile Money</SelectItem>
                <SelectItem value="cm.orange">Orange Money</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Numéro de téléphone</Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+237 6XX XX XX XX" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
          <Button onClick={() => mut.mutate()} disabled={mut.isPending}>
            {mut.isPending ? "…" : Number(amount) > 0 && Number(amount) < 5000 ? "Retirer maintenant" : "Envoyer la demande"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function NotchpayTopupButton({ wallet }: { wallet: Wallet }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [channel, setChannel] = useState<"cm.mtn" | "cm.orange">("cm.mtn");
  const [phone, setPhone] = useState("");
  const [pendingRef, setPendingRef] = useState<string | null>(null);
  const qc = useQueryClient();
  const chargeFn = useServerFn(chargeNotchpayTopup);

  const mut = useMutation({
    mutationFn: async () => {
      const amt = Math.round(Number(amount));
      if (!amt || amt <= 0) throw new Error("Montant invalide");
      if (!/^\+?\d{8,15}$/.test(phone.replace(/\s+/g, ""))) {
        throw new Error("Numéro de téléphone invalide");
      }
      return chargeFn({
        data: { wallet_id: wallet.id, amount_fcfa: amt, channel, phone },
      });
    },
    onSuccess: (res) => {
      setPendingRef(res.reference);
      toast.success("Confirmez la demande sur votre téléphone (USSD).");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Poll transaction status while waiting for the webhook
  useQuery({
    queryKey: ["notchpay-status", pendingRef],
    enabled: !!pendingRef,
    refetchInterval: 3000,
    queryFn: async () => {
      const { data } = await supabase
        .from("wallet_transactions")
        .select("status")
        .in("provider", ["notchpay", "apay"])
        .eq("provider_ref", pendingRef!)
        .maybeSingle();
      const s = data?.status;
      if (s === "completed") {
        toast.success("Recharge confirmée ✓");
        setPendingRef(null); setOpen(false); setAmount(""); setPhone("");
        qc.invalidateQueries({ queryKey: ["wallets"] });
        qc.invalidateQueries({ queryKey: ["wallet-txs"] });
      } else if (s === "failed") {
        toast.error("Paiement échoué ou annulé.");
        setPendingRef(null);
      }
      return s ?? "pending";
    },
  });

  const waiting = !!pendingRef;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => { if (!waiting) setOpen(v); }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <Smartphone className="mr-1 h-4 w-4" />Recharger
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Recharger via Mobile Money</DialogTitle>
        </DialogHeader>

        {waiting ? (
          <div className="space-y-3 py-4 text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-sm font-medium">Vérifiez votre téléphone</p>
            <p className="text-xs text-muted-foreground">
              Composez le code USSD reçu pour confirmer le paiement. Le solde
              sera crédité automatiquement.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <Label>Opérateur</Label>
              <Select value={channel} onValueChange={(v) => setChannel(v as "cm.mtn" | "cm.orange")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cm.mtn">MTN Mobile Money</SelectItem>
                  <SelectItem value="cm.orange">Orange Money</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Numéro de téléphone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2376XXXXXXXX" />
            </div>
            <div>
              <Label>Montant (FCFA)</Label>
              <Input type="number" min={100} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="1000" />
            </div>
          </div>
        )}

        <DialogFooter>
          {!waiting && (
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
              <Button onClick={() => mut.mutate()} disabled={mut.isPending}>
                {mut.isPending ? "Envoi…" : "Payer"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TxDialog({
  wallet, defaultDirection, trigger, onDone,
}: {
  wallet: Wallet;
  defaultDirection: Direction;
  trigger: React.ReactNode;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<Category>(
    defaultDirection === "credit"
      ? (wallet.kind === "savings" ? "savings_deposit" : wallet.kind === "sales" ? "sale" : "topup")
      : (wallet.kind === "savings" ? "savings_withdraw" : "payout"),
  );
  const [description, setDescription] = useState("");

  const submit = useMutation({
    mutationFn: async () => {
      const amt = Math.round(Number(amount));
      if (!amt || amt <= 0) throw new Error("Montant invalide");
      if (defaultDirection === "debit" && amt > Number(wallet.balance_fcfa)) {
        throw new Error("Solde insuffisant");
      }
      const { error } = await supabase.from("wallet_transactions").insert({
        wallet_id: wallet.id,
        direction: defaultDirection,
        amount_fcfa: amt,
        category,
        description: description || null,
        status: "completed",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Opération enregistrée");
      setOpen(false); setAmount(""); setDescription("");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const isCredit = defaultDirection === "credit";
  const creditCats: Category[] = ["topup", "sale", "savings_deposit", "transfer_in", "adjustment"];
  const debitCats: Category[] = ["payout", "purchase", "savings_withdraw", "transfer_out", "fee", "adjustment"];
  const cats = isCredit ? creditCats : debitCats;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isCredit ? "Créditer" : "Débiter"} — {KIND_META[wallet.kind].label}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Montant (FCFA)</Label>
            <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
          </div>
          <div>
            <Label>Catégorie</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as Category)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {cats.map((c) => <SelectItem key={c} value={c}>{CAT_LABEL[c]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Description (optionnel)</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Note libre" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
          <Button onClick={() => submit.mutate()} disabled={submit.isPending}>
            {submit.isPending ? "..." : "Valider"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TransferDialog({
  fromWallet, wallets, trigger, onDone,
}: {
  fromWallet: Wallet;
  wallets: Wallet[];
  trigger: React.ReactNode;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [toId, setToId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");

  const others = wallets.filter((w) => w.id !== fromWallet.id);

  const submit = useMutation({
    mutationFn: async () => {
      const amt = Math.round(Number(amount));
      if (!amt || amt <= 0) throw new Error("Montant invalide");
      if (!toId) throw new Error("Choisissez un portefeuille destinataire");
      if (amt > Number(fromWallet.balance_fcfa)) throw new Error("Solde insuffisant");
      const { error: e1 } = await supabase.from("wallet_transactions").insert({
        wallet_id: fromWallet.id, direction: "debit", amount_fcfa: amt,
        category: "transfer_out", status: "completed",
        related_wallet_id: toId, description: description || `Transfert vers ${toId.slice(0, 8)}`,
      });
      if (e1) throw e1;
      const { error: e2 } = await supabase.from("wallet_transactions").insert({
        wallet_id: toId, direction: "credit", amount_fcfa: amt,
        category: "transfer_in", status: "completed",
        related_wallet_id: fromWallet.id, description: description || `Transfert depuis ${fromWallet.id.slice(0, 8)}`,
      });
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success("Transfert effectué");
      setOpen(false); setAmount(""); setToId(""); setDescription("");
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transfert — depuis {KIND_META[fromWallet.kind].label}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Vers</Label>
            <Select value={toId} onValueChange={setToId}>
              <SelectTrigger><SelectValue placeholder="Choisir un portefeuille" /></SelectTrigger>
              <SelectContent>
                {others.length === 0 && <SelectItem disabled value="_none">Aucun autre portefeuille</SelectItem>}
                {others.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {KIND_META[w.kind].label} — {fcfa(Number(w.balance_fcfa))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Montant (FCFA)</Label>
            <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <Label>Description</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
          <Button onClick={() => submit.mutate()} disabled={submit.isPending}>
            {submit.isPending ? "..." : "Transférer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TxList({ txs, wallets }: { txs: Tx[]; wallets: Wallet[] }) {
  const walletById = useMemo(() => {
    const m = new Map<string, Wallet>();
    wallets.forEach((w) => m.set(w.id, w));
    return m;
  }, [wallets]);

  if (txs.length === 0) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">Aucune opération</Card>;
  }

  return (
    <Card className="divide-y">
      {txs.map((t) => {
        const w = walletById.get(t.wallet_id);
        const isCredit = t.direction === "credit";
        return (
          <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className={`grid h-9 w-9 place-items-center rounded-full ${isCredit ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-red-500/15 text-red-700 dark:text-red-300"}`}>
                {isCredit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{CAT_LABEL[t.category]}{t.description ? ` — ${t.description}` : ""}</p>
                <p className="text-xs text-muted-foreground">
                  {w ? KIND_META[w.kind].label : "—"} · {dateShort(t.created_at)}
                  {t.status !== "completed" && <> · <span className="uppercase">{t.status}</span></>}
                </p>
              </div>
            </div>
            <div className={`shrink-0 font-semibold ${isCredit ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
              {isCredit ? "+" : "−"}{fcfa(Number(t.amount_fcfa))}
            </div>
          </div>
        );
      })}
    </Card>
  );
}

function PointsCard({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const redeemFn = useServerFn(redeemPoints);
  const [amount, setAmount] = useState("");
  const { data: pts = 0 } = useQuery({
    queryKey: ["points", userId],
    queryFn: async () => {
      const { data } = await supabase.rpc("available_points", { _user: userId });
      return Number(data ?? 0);
    },
  });
  const mut = useMutation({
    mutationFn: async () => {
      const n = Math.round(Number(amount));
      if (!n || n <= 0) throw new Error("Montant invalide");
      if (n > pts) throw new Error("Points insuffisants");
      return redeemFn({ data: { points: n } });
    },
    onSuccess: (res) => {
      toast.success(`+${fcfa(res.credited_fcfa)} crédités`);
      setAmount("");
      qc.invalidateQueries({ queryKey: ["points"] });
      qc.invalidateQueries({ queryKey: ["wallets"] });
      qc.invalidateQueries({ queryKey: ["wallet-txs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
      <div>
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Points fidélité</p>
        <p className="mt-1 font-display text-3xl font-bold">{pts.toLocaleString()} pts</p>
        <p className="text-xs text-muted-foreground">1 point = 1 FCFA · convertibles vers votre portefeuille</p>
      </div>
      <div className="flex items-end gap-2">
        <div>
          <Label>Convertir</Label>
          <Input type="number" min={1} max={pts} value={amount}
            onChange={(e) => setAmount(e.target.value)} placeholder={pts ? String(pts) : "0"} className="w-32" />
        </div>
        <Button onClick={() => mut.mutate()} disabled={mut.isPending || !amount || pts === 0}>
          {mut.isPending ? "…" : "Convertir"}
        </Button>
      </div>
    </Card>
  );
}
