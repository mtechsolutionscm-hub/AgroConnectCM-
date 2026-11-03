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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import {
  updatePlatformSettings, setAgencyActive, listAdminAgencies,
  listAdminDisputes, resolveDispute, createAgency, reviewAgency,
  listAdminOrders, listAdminUsers, setUserRole, listAdminTransactions,
  updateAgencyFeeTiers, adminInviteUser, adminSetUserBanned, adminDeleteUser,
} from "@/lib/admin.functions";
import { adminTakeoverDelivery } from "@/lib/checkout.functions";
import { generateCoopCredentials } from "@/lib/coop-auth.functions";
import { seedDemoData } from "@/lib/demo-seed.functions";
import { reconcileNotchpayNow, simulateNotchpayWebhook, listNotchpayEvents, runNotchpayEventBattery } from "@/lib/notchpay-admin.functions";
import * as adminLedgerFns from "@/lib/admin-ledger.functions";
import * as walletPayoutFns from "@/lib/wallet-payout.functions";
import * as adminWalletsFns from "@/lib/admin-wallets.functions";

import { fcfa, dateShort, pickTierFee, type FeeTier } from "@/lib/format";
import { parseSheetFile, exportCsv, exportXlsx, downloadTemplate } from "@/lib/spreadsheet";

import { ShieldCheck, Settings2, Truck, AlertTriangle, Building2, KeyRound, Copy, Package, Users, Wallet, Database, RefreshCw, UserCog, Check, X, LayoutDashboard, ImageIcon, Radio, Printer, Download, Share2, Scale, Sparkles, FileText, Plus, Trash2, Landmark } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AdminOverview } from "@/components/admin-overview";
import { AdminListings } from "@/components/admin-listings";
import { AdminOfflineVolume } from "@/components/admin-offline-volume";



export const Route = createFileRoute("/admin")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Administration — AgroConnect" },
    { name: "description", content: "Gestion des contenus, institutions, utilisateurs, commandes et finances AgroConnect." },
    { property: "og:title", content: "Administration — AgroConnect" },
    { property: "og:description", content: "Gestion des contenus, institutions, utilisateurs, commandes et finances AgroConnect." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminPage,
});

function AdminPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();

  const listAgenciesFn = useServerFn(listAdminAgencies);
  const listDisputesFn = useServerFn(listAdminDisputes);
  const updateSettingsFn = useServerFn(updatePlatformSettings);
  const setActiveFn = useServerFn(setAgencyActive);
  const resolveFn = useServerFn(resolveDispute);
  const createAgencyFn = useServerFn(createAgency);
  const reviewAgencyFn = useServerFn(reviewAgency);
  const generateCoopFn = useServerFn(generateCoopCredentials);
  const listOrdersFn = useServerFn(listAdminOrders);
  const listUsersFn = useServerFn(listAdminUsers);
  const listTxFn = useServerFn(listAdminTransactions);
  const setRoleFn = useServerFn(setUserRole);
  const seedDemoFn = useServerFn(seedDemoData);
  const seedMut = useMutation({
    mutationFn: () => seedDemoFn(),
    onSuccess: (res: any) => {
      const s = res?.summary ?? {};
      toast.success(`Données de démo chargées — ${s.cooperatives ?? 0} coops, ${s.market_prices ?? 0} prix, ${s.trainings ?? 0} formations, ${s.alerts ?? 0} alertes, ${s.jobs ?? 0} emplois, ${s.delivery_agencies ?? 0} transporteurs, ${s.listings ?? 0} produits.`);
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });



  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: isAdmin, isLoading: adminLoading } = useQuery({
    queryKey: ["is-admin", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("user_roles")
        .select("user_id").eq("user_id", user!.id).eq("role", "admin").maybeSingle();
      return !!data;
    },
  });

  const { data: settings } = useQuery({
    queryKey: ["platform-settings"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data } = await supabase.from("platform_settings").select("*").eq("id", true).single();
      return data;
    },
  });

  const { data: agencies = [] } = useQuery({
    queryKey: ["admin-agencies"],
    enabled: !!isAdmin,
    queryFn: async () => (await listAgenciesFn()) as any[],
  });

  const { data: disputes = [] } = useQuery({
    queryKey: ["admin-disputes"],
    enabled: !!isAdmin,
    queryFn: async () => (await listDisputesFn()) as any[],
  });

  const { data: coops = [] } = useQuery({
    queryKey: ["admin-coops"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data } = await supabase
        .from("cooperatives")
        .select("id, name, region, country, commission_pct")
        .order("created_at", { ascending: false });
      return (data ?? []) as any[];
    },
  });

  const { data: adminOrders = [] } = useQuery({
    queryKey: ["admin-orders"],
    enabled: !!isAdmin,
    queryFn: async () => (await listOrdersFn()) as any[],
    refetchInterval: 10000,
  });
  const { data: adminUsers = [] } = useQuery({
    queryKey: ["admin-users"],
    enabled: !!isAdmin,
    queryFn: async () => (await listUsersFn()) as any[],
  });
  const { data: adminTx = [] } = useQuery({
    queryKey: ["admin-tx"],
    enabled: !!isAdmin,
    queryFn: async () => (await listTxFn()) as any[],
    refetchInterval: 10000,
  });
  const roleMut = useMutation({
    mutationFn: (v: { user_id: string; role: any; action: "grant" | "revoke" }) => setRoleFn({ data: v }),
    onSuccess: () => { toast.success("Rôle mis à jour"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const takeoverFn = useServerFn(adminTakeoverDelivery);
  const takeoverMut = useMutation({
    mutationFn: (order_id: string) => takeoverFn({ data: { order_id } }),
    onSuccess: () => {
      toast.success("Commande prise en charge — visible dans /deliveries");
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Demandes de rôle (validation admin)
  const { data: roleRequests = [] } = useQuery({
    queryKey: ["admin-role-requests"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data } = await supabase
        .from("role_requests")
        .select("id, user_id, role, status, note, created_at")
        .order("created_at", { ascending: false });
      return (data ?? []) as any[];
    },
    refetchInterval: 15000,
  });
  const reviewRoleMut = useMutation({
    mutationFn: async (v: { id: string; status: "approved" | "rejected" }) => {
      const { error } = await supabase
        .from("role_requests")
        .update({ status: v.status })
        .eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Demande traitée");
      qc.invalidateQueries({ queryKey: ["admin-role-requests"] });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const pendingRoleRequests = roleRequests.filter((r: any) => r.status === "pending");


  const [issued, setIssued] = useState<{ coop: string; login_id: string; password: string } | null>(null);
  const genCredMut = useMutation({
    mutationFn: (cooperative_id: string) => generateCoopFn({ data: { cooperative_id } }),
    onSuccess: (res) => {
      setIssued({ coop: res.coop_name, login_id: res.login_id, password: res.password });
      qc.invalidateQueries({ queryKey: ["admin-coops"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [platformPct, setPlatformPct] = useState<string>("");
  const [pointsPct, setPointsPct] = useState<string>("");

  useEffect(() => {
    if (settings) {
      setPlatformPct(String(settings.platform_commission_pct));
      setPointsPct(String(settings.points_rate_pct));
    }
  }, [settings]);

  const saveSettings = useMutation({
    mutationFn: () => updateSettingsFn({ data: {
      platform_commission_pct: Number(platformPct),
      points_rate_pct: Number(pointsPct),
    }}),
    onSuccess: () => { toast.success("Paramètres enregistrés"); qc.invalidateQueries({ queryKey: ["platform-settings"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleAgency = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      setActiveFn({ data: { id, is_active }}),
    onSuccess: () => { toast.success("Agence mise à jour"); qc.invalidateQueries({ queryKey: ["admin-agencies"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const resolve = useMutation({
    mutationFn: ({ order_id, action }: { order_id: string; action: "refund"|"release" }) =>
      resolveFn({ data: { order_id, action }}),
    onSuccess: (_, v) => {
      toast.success(v.action === "refund" ? "Commande remboursée" : "Fonds libérés");
      qc.invalidateQueries({ queryKey: ["admin-disputes"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [newAgency, setNewAgency] = useState({ name: "", phone: "", region: "", zone: "", base_fee_fcfa: "1000" });
  const addAgency = useMutation({
    mutationFn: () => createAgencyFn({ data: {
      name: newAgency.name.trim(),
      phone: newAgency.phone.trim() || null,
      region: newAgency.region.trim() || null,
      zone: newAgency.zone.trim() || null,
      base_fee_fcfa: Number(newAgency.base_fee_fcfa) || 0,
      is_active: true,
    }}),
    onSuccess: () => {
      toast.success("Agence créée");
      setNewAgency({ name: "", phone: "", region: "", zone: "", base_fee_fcfa: "1000" });
      qc.invalidateQueries({ queryKey: ["admin-agencies"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [reviewNote, setReviewNote] = useState<Record<string, string>>({});
  const reviewMut = useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: "approve" | "reject"; note?: string }) =>
      reviewAgencyFn({ data: { id, action, note } }),
    onSuccess: (_, v) => {
      toast.success(v.action === "approve" ? "Agence approuvée" : "Agence refusée");
      setReviewNote((s) => ({ ...s, [v.id]: "" }));
      qc.invalidateQueries({ queryKey: ["admin-agencies"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [activeTab, setActiveTab] = useState("overview");

  if (!user || adminLoading) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;
  if (!isAdmin) return (
    <div className="container-app py-16 text-center">
      <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
      <p className="text-muted-foreground">Réservé aux administrateurs.</p>
    </div>
  );

  const openDisputes = (disputes as any[]).length;
  const pendingAgencies = (agencies as any[]).filter((a: any) => a.approval_status === "pending").length;
  const activeOrders = (adminOrders as any[]).filter((o: any) => !["settled", "refunded", "cancelled"].includes(o.status)).length;


  return (
    <div className="min-h-[calc(100vh-3.5rem)] w-full bg-muted/30 lg:min-h-[calc(100vh-4rem)]">
      <div className="border-b border-border/60 bg-gradient-to-r from-forest via-forest to-primary/90 text-primary-foreground">
        <div className="container-app py-5 sm:py-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 font-display text-xl font-black tracking-tight sm:text-2xl">
                <Sparkles className="h-5 w-5 shrink-0 text-gold" />
                <span className="truncate">Console d'administration</span>
              </h1>
              <p className="mt-1 line-clamp-1 max-w-2xl text-xs text-primary-foreground/75 sm:text-sm">
                Pilotage plateforme : commandes, litiges, utilisateurs, transactions et paramètres.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-2">
              <Button asChild variant="secondary" size="sm"><Link to="/cms"><LayoutDashboard className="mr-1 h-4 w-4" />CMS</Link></Button>
              <Button asChild size="sm" variant="outline" className="border-primary-foreground/40 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20">
                <Link to="/alerts"><AlertTriangle className="mr-1 h-4 w-4" />Climat</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="border-primary-foreground/40 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20">
                <Link to="/institution"><Landmark className="mr-1 h-4 w-4" />Institutions</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="border-primary-foreground/40 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20">
                <Link to="/deliveries"><Truck className="mr-1 h-4 w-4" />Livraisons</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
      <div className="container-app py-6 space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className="inline-flex w-max">
            <TabsTrigger value="overview"><LayoutDashboard className="mr-1 h-4 w-4" />Vue d'ensemble</TabsTrigger>
            <TabsTrigger value="orders"><Package className="mr-1 h-4 w-4" />Commandes ({adminOrders.length})</TabsTrigger>
            <TabsTrigger value="listings"><ImageIcon className="mr-1 h-4 w-4" />Produits</TabsTrigger>
            <TabsTrigger value="disputes"><AlertTriangle className="mr-1 h-4 w-4" />Litiges ({disputes.length})</TabsTrigger>
            <TabsTrigger value="agencies"><Truck className="mr-1 h-4 w-4" />Agences ({agencies.length})</TabsTrigger>
            <TabsTrigger value="coops"><Building2 className="mr-1 h-4 w-4" />Coopératives ({coops.length})</TabsTrigger>
            <TabsTrigger value="users"><Users className="mr-1 h-4 w-4" />Utilisateurs ({adminUsers.length})</TabsTrigger>
            <TabsTrigger value="role-requests"><UserCog className="mr-1 h-4 w-4" />Rôles ({pendingRoleRequests.length})</TabsTrigger>
            <TabsTrigger value="transactions"><Wallet className="mr-1 h-4 w-4" />Transactions</TabsTrigger>
            <TabsTrigger value="ledger"><FileText className="mr-1 h-4 w-4" />Grand livre</TabsTrigger>
            <TabsTrigger value="wallets"><Wallet className="mr-1 h-4 w-4" />Portefeuilles</TabsTrigger>
            <TabsTrigger value="settings"><Settings2 className="mr-1 h-4 w-4" />Paramètres</TabsTrigger>
            <TabsTrigger value="notifications"><Radio className="mr-1 h-4 w-4" />Notifications</TabsTrigger>

          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-4">
          <AdminOverview
            agenciesPending={pendingAgencies}
            disputesOpen={openDisputes}
            roleRequestsPending={pendingRoleRequests.length}
            ordersActive={activeOrders}
            usersTotal={adminUsers.length}
            onGoto={setActiveTab}
          />
        </TabsContent>

        <TabsContent value="listings" className="mt-4">
          <AdminListings />
        </TabsContent>



        <TabsContent value="settings">
          <Card className="max-w-lg p-6">
            <h2 className="mb-4 font-display text-lg font-bold">Commissions et points</h2>
            <div className="space-y-4">
              <div>
                <Label>Commission plateforme (%)</Label>
                <Input type="number" step="0.5" min="0" max="50"
                  value={platformPct} onChange={(e) => setPlatformPct(e.target.value)} />
                <p className="mt-1 text-xs text-muted-foreground">Prélevée sur chaque commande.</p>
              </div>
              <div>
                <Label>Taux points fidélité (%)</Label>
                <Input type="number" step="0.5" min="0" max="20"
                  value={pointsPct} onChange={(e) => setPointsPct(e.target.value)} />
                <p className="mt-1 text-xs text-muted-foreground">100 points = 100 FCFA. Ex : 1 % du total.</p>
              </div>
              <Button onClick={() => saveSettings.mutate()} disabled={saveSettings.isPending}>
                {saveSettings.isPending ? "…" : "Enregistrer"}
              </Button>
            </div>
          </Card>
          <AdminOfflineVolume settings={settings} />
        </TabsContent>

        <TabsContent value="agencies" className="space-y-4">
          {/* Pending queue */}
          {(() => {
            const pending = (agencies as any[]).filter((a) => a.approval_status === "pending");
            if (pending.length === 0) return null;
            return (
              <Card className="border-amber-400/60 p-4">
                <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4" />En attente d'approbation ({pending.length})
                </h2>
                <ul className="space-y-3">
                  {pending.map((a: any) => (
                    <li key={a.id} className="rounded-lg border border-border p-3">
                      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium">{a.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {[a.region, a.zone].filter(Boolean).join(" · ") || "—"}
                            {a.phone && ` · ${a.phone}`} — Frais base {fcfa(a.base_fee_fcfa)}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">Enregistrée {dateShort(a.created_at)}</p>
                        </div>
                        <Badge variant="outline" className="border-amber-400 text-amber-700 dark:text-amber-400">En attente</Badge>
                      </div>
                      <Textarea rows={2} placeholder="Note à l'utilisateur (motif de refus ou consigne)"
                        value={reviewNote[a.id] ?? ""}
                        onChange={(e) => setReviewNote((s) => ({ ...s, [a.id]: e.target.value }))} />
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button size="sm"
                          onClick={() => reviewMut.mutate({ id: a.id, action: "approve", note: reviewNote[a.id]?.trim() || undefined })}
                          disabled={reviewMut.isPending}>Approuver</Button>
                        <Button size="sm" variant="destructive"
                          onClick={() => {
                            if (!reviewNote[a.id]?.trim()) return toast.error("Ajoutez une note expliquant le refus");
                            reviewMut.mutate({ id: a.id, action: "reject", note: reviewNote[a.id]!.trim() });
                          }}
                          disabled={reviewMut.isPending}>Refuser</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })()}

          <Card className="p-6">
            <h2 className="mb-3 font-display text-lg font-bold">Nouvelle agence</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Nom *</Label><Input value={newAgency.name} onChange={(e) => setNewAgency({ ...newAgency, name: e.target.value })} /></div>
              <div><Label>Téléphone</Label><Input value={newAgency.phone} onChange={(e) => setNewAgency({ ...newAgency, phone: e.target.value })} /></div>
              <div><Label>Région</Label><Input value={newAgency.region} onChange={(e) => setNewAgency({ ...newAgency, region: e.target.value })} /></div>
              <div><Label>Zone</Label><Input value={newAgency.zone} onChange={(e) => setNewAgency({ ...newAgency, zone: e.target.value })} /></div>
              <div><Label>Frais de base (FCFA) *</Label><Input type="number" min="0" value={newAgency.base_fee_fcfa} onChange={(e) => setNewAgency({ ...newAgency, base_fee_fcfa: e.target.value })} /></div>
            </div>
            <Button className="mt-4" onClick={() => addAgency.mutate()} disabled={addAgency.isPending || !newAgency.name.trim()}>
              {addAgency.isPending ? "…" : "Créer l'agence"}
            </Button>
          </Card>

          <Card className="p-4">
            <h3 className="mb-2 px-2 text-sm font-semibold text-muted-foreground">Toutes les agences</h3>
            {agencies.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Aucune agence enregistrée.</p>
            ) : (
              <ul className="divide-y">
                {agencies.map((a: any) => {
                  const status = a.approval_status ?? (a.is_active ? "approved" : "pending");
                  const statusLabel = status === "approved" ? "Approuvée" : status === "rejected" ? "Refusée" : "En attente";
                  return (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="font-medium">{a.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {[a.region, a.zone].filter(Boolean).join(" · ")} — Frais base {fcfa(a.base_fee_fcfa)}
                          {a.phone && ` · ${a.phone}`}
                        </p>
                        {a.admin_note && (
                          <p className="mt-1 text-xs italic text-muted-foreground">Note : {a.admin_note}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant={status === "approved" ? "default" : status === "rejected" ? "destructive" : "outline"}>
                          {statusLabel}
                        </Badge>
                        {status === "approved" && (
                          <Switch checked={a.is_active}
                            onCheckedChange={(v) => toggleAgency.mutate({ id: a.id, is_active: v })} />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="disputes">
          <Card className="p-4">
            {disputes.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Aucun litige en cours.</p>
            ) : (
              <ul className="space-y-3">
                {disputes.map((d: any) => (
                  <li key={d.id} className="rounded-lg border border-amber-400/40 bg-amber-50/40 p-4 dark:bg-amber-900/20">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <Link to="/orders/$id" params={{ id: d.id }} className="font-medium hover:underline">
                        Commande #{d.id.slice(0, 8)}
                      </Link>
                      <span className="text-xs text-muted-foreground">{dateShort(d.disputed_at)}</span>
                    </div>
                    <p className="text-sm">{d.dispute_reason}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Total {fcfa(d.total_cfa)} · Paiement {d.payment_method} · Statut {d.status}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="destructive"
                        onClick={() => resolve.mutate({ order_id: d.id, action: "refund" })}>
                        Rembourser
                      </Button>
                      <Button size="sm"
                        onClick={() => resolve.mutate({ order_id: d.id, action: "release" })}>
                        Libérer au vendeur
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>
        <TabsContent value="coops">
          <div className="space-y-4">
            <CoopApplicationsPanel />
            <Card className="p-5">
            <div className="mb-4">
              <h2 className="font-display text-lg font-bold">Accès dashboards coopératives</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Générez un identifiant et un mot de passe temporaires pour permettre à une coopérative
                de se connecter à son tableau de bord de gestion sur <code className="text-xs">/coop-login</code>.
                Le mot de passe n'est affiché qu'une seule fois — communiquez-le au responsable en direct.
              </p>
            </div>
            <ul className="divide-y">
              {coops.map((c: any) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[c.region, c.country].filter(Boolean).join(" · ") || "—"} · Commission {Number(c.commission_pct)} %
                    </p>
                  </div>
                  <Button size="sm" variant="outline"
                    onClick={() => {
                      if (confirm(`Générer un nouveau mot de passe pour "${c.name}" ? L'ancien sera invalidé.`)) {
                        genCredMut.mutate(c.id);
                      }
                    }}
                    disabled={genCredMut.isPending}>
                    <KeyRound className="mr-1 h-3 w-3" />
                    {genCredMut.isPending ? "…" : "Générer accès"}
                  </Button>
                </li>
              ))}
              {coops.length === 0 && (
                <li className="py-6 text-center text-sm text-muted-foreground">Aucune coopérative enregistrée.</li>
              )}
            </ul>
          </Card>
          </div>
        </TabsContent>

        <TabsContent value="orders">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                {adminOrders.length} commande(s) · Prenez en charge une livraison pour agir comme livreur plateforme.
              </p>
              <Button asChild size="sm" variant="outline">
                <Link to="/deliveries"><Truck className="mr-1 h-3.5 w-3.5" />Ouvrir la console livraisons</Link>
              </Button>
            </div>
            {adminOrders.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Aucune commande.</p>
            ) : (
              <ul className="divide-y">
                {adminOrders.map((o: any) => {
                  const activeDelivery = ["paid", "shipped", "delivered_by_agent"].includes(o.status);
                  const noAgency = !o.delivery_agency_id;
                  return (
                    <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <Link to="/orders/$id" params={{ id: o.id }} className="font-medium hover:underline">
                          #{o.id.slice(0, 8)}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {dateShort(o.created_at)} · {o.payment_method} · {fcfa(o.total_cfa)}
                          {o.dispute_status === "open" && " · ⚠️ Litige"}
                          {noAgency && " · ⚠️ Aucune agence assignée"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={o.status === "settled" ? "default" : o.status === "refunded" ? "destructive" : "outline"}>
                          {o.status}
                        </Badge>
                        {activeDelivery && (
                          <Button size="sm" variant="secondary" onClick={() => takeoverMut.mutate(o.id)}
                            disabled={takeoverMut.isPending}>
                            <Truck className="mr-1 h-3.5 w-3.5" />Prendre en charge
                          </Button>
                        )}
                        <Button asChild size="sm" variant="ghost">
                          <Link to="/orders/$id" params={{ id: o.id }}>
                            <Radio className="mr-1 h-3.5 w-3.5" />Suivre
                          </Link>
                        </Button>
                        {["paid","preparing","shipped","delivered_by_agent","delivered_confirmed","settled"].includes(o.status) && (
                          <>
                            <Button asChild size="sm" variant="ghost">
                              <Link to="/orders/$id/ticket" params={{ id: o.id }}>
                                <Printer className="mr-1 h-3.5 w-3.5" />Reçu
                              </Link>
                            </Button>
                            <Button asChild size="sm" variant="ghost">
                              <Link to="/orders/$id/ticket" params={{ id: o.id }} hash="download">
                                <Download className="mr-1 h-3.5 w-3.5" />PDF
                              </Link>
                            </Button>
                            <Button
                              type="button" size="sm" variant="ghost"
                              onClick={async () => {
                                const url = `${window.location.origin}/orders/${o.id}/ticket`;
                                try {
                                  if ((navigator as any).share) {
                                    await (navigator as any).share({
                                      title: `Reçu commande #${o.id.slice(0, 8).toUpperCase()}`,
                                      text: "Reçu AgroConnect",
                                      url,
                                    });
                                  } else {
                                    await navigator.clipboard.writeText(url);
                                    toast.success("Lien du reçu copié");
                                  }
                                } catch (e: any) {
                                  if (e?.name !== "AbortError") toast.error("Partage impossible");
                                }
                              }}
                            >
                              <Share2 className="mr-1 h-3.5 w-3.5" />Partager
                            </Button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </TabsContent>


        <TabsContent value="users">
          <UsersAdminPanel adminUsers={adminUsers} roleMut={roleMut} currentUserId={user?.id} onRefresh={() => qc.invalidateQueries({ queryKey: ["admin","users"] })} />
        </TabsContent>

        <TabsContent value="transactions">
          <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h3 className="font-display text-sm font-bold">Réconciliation NotchPay</h3>
              <p className="text-xs text-muted-foreground">
                Vérifie et met à jour toutes les transactions en attente (jusqu'à 30 jours).
                S'exécute automatiquement toutes les 5 minutes.
              </p>
            </div>
            <ReconcileButton />
          </Card>
          <WebhookSimulatorCard />
          <NotchpayEventsCard />


          <Card className="p-4">
            {adminTx.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Aucune transaction.</p>
            ) : (
              <ul className="divide-y">
                {adminTx.map((t: any) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {t.direction === "credit" ? "+" : "−"} {fcfa(t.amount_fcfa)}
                        <span className="ml-2 text-xs text-muted-foreground">{t.category}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {dateShort(t.created_at)} · {t.description || "—"}
                        {t.provider && ` · ${t.provider}`}
                      </p>
                    </div>
                    <Badge variant={t.status === "completed" ? "default" : "outline"}>{t.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          <LedgerPanel />
        </TabsContent>

        <TabsContent value="wallets">
          <WalletsAdminPanel />
        </TabsContent>





        <TabsContent value="notifications">
          <AdminNotificationComposer users={adminUsers} orders={adminOrders} coops={coops} />
        </TabsContent>

        <TabsContent value="role-requests">
          <Card className="p-6">
            <h2 className="mb-4 font-display text-lg font-bold">Demandes de rôle</h2>
            {roleRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune demande pour le moment.</p>
            ) : (
              <div className="space-y-2">
                {roleRequests.map((r: any) => {
                  const u = adminUsers.find((x: any) => x.id === r.user_id);
                  const label = u?.full_name || u?.email || r.user_id.slice(0, 8);
                  const isPending = r.status === "pending";
                  return (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                      <div className="min-w-0">
                        <p className="font-medium">{label}</p>
                        <p className="text-xs text-muted-foreground">
                          Rôle demandé&nbsp;: <span className="font-semibold">{r.role}</span> · {dateShort(r.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={isPending ? "secondary" : r.status === "approved" ? "default" : "destructive"}>
                          {r.status}
                        </Badge>
                        {isPending && (
                          <>
                            <Button size="sm" disabled={reviewRoleMut.isPending}
                              onClick={() => reviewRoleMut.mutate({ id: r.id, status: "approved" })}>
                              <Check className="mr-1 h-4 w-4" /> Approuver
                            </Button>
                            <Button size="sm" variant="outline" disabled={reviewRoleMut.isPending}
                              onClick={() => reviewRoleMut.mutate({ id: r.id, status: "rejected" })}>
                              <X className="mr-1 h-4 w-4" /> Refuser
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!issued} onOpenChange={(v) => { if (!v) setIssued(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />Identifiants créés
            </DialogTitle>
          </DialogHeader>
          {issued && (
            <div className="space-y-3">
              <p className="text-sm">
                Voici les identifiants pour <strong>{issued.coop}</strong>. Communiquez-les au responsable —
                ce mot de passe ne sera <strong>plus jamais affiché</strong>.
              </p>
              <CredRow label="Identifiant" value={issued.login_id} />
              <CredRow label="Mot de passe" value={issued.password} />
              <p className="text-xs text-muted-foreground">
                Connexion : <code>/coop-login</code>
              </p>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  const url = `${window.location.origin}/coop-login?login=${encodeURIComponent(issued.login_id)}&pass=${encodeURIComponent(issued.password)}`;
                  navigator.clipboard.writeText(url).then(
                    () => toast.success("Lien magique copié — envoyez-le au responsable"),
                    () => toast.error("Copie impossible"),
                  );
                }}
              >
                Copier le lien magique de connexion
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setIssued(null)}>J'ai noté</Button>
          </DialogFooter>

        </DialogContent>
      </Dialog>

    </div>
    </div>
  );
}

function ReconcileButton() {
  const fn = useServerFn(reconcileNotchpayNow);
  const mut = useMutation({
    mutationFn: async () => fn(),
    onSuccess: (r: any) => toast.success(`${r.checked} vérifiés · ${r.completed} complétés · ${r.failed} échoués · ${r.still_pending} en attente`),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Button onClick={() => mut.mutate()} disabled={mut.isPending} size="sm">
      <RefreshCw className={`mr-2 h-4 w-4 ${mut.isPending ? "animate-spin" : ""}`} />
      {mut.isPending ? "Vérification…" : "Réconcilier maintenant"}
    </Button>
  );
}

function WebhookSimulatorCard() {
  const fn = useServerFn(simulateNotchpayWebhook);
  const battery = useServerFn(runNotchpayEventBattery);
  const [orderId, setOrderId] = useState("");
  const [mode, setMode] = useState<"sandbox" | "live">("sandbox");
  const [outcome, setOutcome] = useState<"success" | "failed">("success");
  const [result, setResult] = useState<any>(null);
  const [report, setReport] = useState<any>(null);
  const mut = useMutation({
    mutationFn: async () => fn({ data: { orderId: orderId.trim(), mode, outcome } }),
    onSuccess: (r) => { setResult(r); toast.success(`Webhook ${mode} · ${r.outcome}`); },
    onError: (e: Error) => { setResult(null); toast.error(e.message); },
  });
  const bat = useMutation({
    mutationFn: async () => battery({ data: { orderId: orderId.trim() } }),
    onSuccess: (r: any) => { setReport(r); toast.success(`Batterie: ${r.summary.passed}/${r.summary.total} OK`); },
    onError: (e: Error) => { setReport(null); toast.error(e.message); },
  });
  return (
    <Card className="mb-4 space-y-3 p-4">
      <div>
        <h3 className="font-display text-sm font-bold">Simulateur webhook NotchPay</h3>
        <p className="text-xs text-muted-foreground">
          Injecte une transaction test liée à une commande puis exécute la finalisation (sandbox ou live).
          Vérifie que la commande bascule sur <code>paid</code> (succès) ou <code>cancelled</code> (échec).
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-[240px]">
          <label className="text-xs text-muted-foreground">ID commande</label>
          <input
            className="w-full rounded-md border bg-background px-2 py-1 text-sm"
            placeholder="uuid de la commande"
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
          />
        </div>
        <select className="rounded-md border bg-background px-2 py-1 text-sm" value={mode} onChange={(e) => setMode(e.target.value as any)}>
          <option value="sandbox">Sandbox</option>
          <option value="live">Live</option>
        </select>
        <select className="rounded-md border bg-background px-2 py-1 text-sm" value={outcome} onChange={(e) => setOutcome(e.target.value as any)}>
          <option value="success">payment.complete</option>
          <option value="failed">payment.failed</option>
        </select>
        <Button size="sm" onClick={() => mut.mutate()} disabled={!orderId || mut.isPending}>
          {mut.isPending ? "Simulation…" : "Envoyer webhook"}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => bat.mutate()} disabled={!orderId || bat.isPending}>
          {bat.isPending ? "Batterie 8 events…" : "Lancer batterie 8 events"}
        </Button>
      </div>
      {result && (
        <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(result, null, 2)}</pre>
      )}
      {report && (
        <div className="space-y-2">
          <div className="text-xs font-semibold">
            Rapport batterie — {report.summary.passed}/{report.summary.total} OK
            {report.summary.failed > 0 && <span className="text-destructive"> · {report.summary.failed} échec(s)</span>}
          </div>
          <div className="overflow-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted">
                <tr>
                  <th className="p-2 text-left">Event</th>
                  <th className="p-2 text-left">Scope</th>
                  <th className="p-2 text-left">Attendu</th>
                  <th className="p-2 text-left">Réel</th>
                  <th className="p-2 text-left">Latence</th>
                  <th className="p-2 text-left">OK</th>
                </tr>
              </thead>
              <tbody>
                {report.steps.map((s: any, i: number) => (
                  <tr key={i} className={s.ok ? "" : "bg-destructive/10"}>
                    <td className="p-2 font-mono">{s.event}</td>
                    <td className="p-2">{s.scope}</td>
                    <td className="p-2 font-mono">{JSON.stringify(s.expected)}</td>
                    <td className="p-2 font-mono">{JSON.stringify(s.actual)}</td>
                    <td className="p-2">{s.latency_ms} ms</td>
                    <td className="p-2">{s.ok ? "✅" : "❌"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}


function LedgerPanel() {
  const exportFn = useServerFn(adminLedgerFns.exportLedgerCsv);
  const reconFn = useServerFn(adminLedgerFns.walletReconciliation);
  const decideFn = useServerFn(walletPayoutFns.decidePayout);
  const qc = useQueryClient();

  const { data: recon } = useQuery({
    queryKey: ["admin-recon"],
    queryFn: async () => reconFn(),
    refetchInterval: 30000,
  });
  const { data: payouts = [] } = useQuery({
    queryKey: ["admin-payouts"],
    queryFn: async () => {
      const { data } = await supabase.from("payout_requests")
        .select("*").order("created_at", { ascending: false }).limit(50);
      return data ?? [];
    },
    refetchInterval: 10000,
  });

  const decide = useMutation({
    mutationFn: async (v: { payout_id: string; action: "approve" | "reject" | "mark_paid" | "mark_failed"; note?: string }) =>
      decideFn({ data: v }),
    onSuccess: () => {
      toast.success("Traité");
      qc.invalidateQueries({ queryKey: ["admin-payouts"] });
      qc.invalidateQueries({ queryKey: ["admin-recon"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const downloadCsv = useMutation({
    mutationFn: async () => exportFn({ data: {} }),
    onSuccess: (r: any) => {
      const blob = new Blob([r.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `grand-livre-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`${r.count} écritures exportées`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const mismatches = (recon as any)?.mismatches ?? [];
  const pending = payouts.filter((p: any) => p.status === "pending");

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="font-display text-sm font-bold">Rapprochement portefeuilles ↔ grand livre</h3>
          <p className="text-xs text-muted-foreground">
            Solde total wallets : <strong>{fcfa((recon as any)?.total_wallet_balance ?? 0)}</strong>
            {" · "}Grand livre : <strong>{fcfa((recon as any)?.total_ledger_balance ?? 0)}</strong>
            {" · "}Écarts : <strong className={mismatches.length ? "text-destructive" : "text-emerald-700"}>{mismatches.length}</strong>
          </p>
        </div>
        <Button size="sm" onClick={() => downloadCsv.mutate()} disabled={downloadCsv.isPending}>
          <Download className="mr-2 h-4 w-4" />Exporter CSV (30j)
        </Button>
      </Card>

      {mismatches.length > 0 && (
        <Card className="border-destructive/30 p-4">
          <h4 className="mb-2 font-semibold text-destructive">⚠️ Portefeuilles avec écart</h4>
          <ul className="divide-y text-sm">
            {mismatches.slice(0, 10).map((m: any) => (
              <li key={m.wallet_id} className="flex justify-between py-2">
                <span className="font-mono text-xs">{m.owner_kind}:{String(m.owner_id).slice(0,8)}:{m.kind}</span>
                <span>Wallet {fcfa(m.wallet_balance)} · Ledger {fcfa(m.ledger_balance)} · Δ <strong className="text-destructive">{fcfa(m.delta)}</strong></span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-4">
        <h3 className="mb-3 font-display text-sm font-bold">Demandes de retrait ({pending.length} en attente)</h3>
        {payouts.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Aucune demande.</p>
        ) : (
          <ul className="divide-y">
            {payouts.map((p: any) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold">{fcfa(p.amount_fcfa)} · {p.channel} · {p.phone}</p>
                  <p className="text-xs text-muted-foreground">
                    {dateShort(p.created_at)} · demande de {String(p.user_id).slice(0, 8)}
                    {p.admin_note && ` · Note : ${p.admin_note}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={p.status === "paid" ? "default" : p.status === "rejected" ? "destructive" : "outline"}>
                    {p.status}
                  </Badge>
                  {p.status === "pending" && (
                    <>
                      <Button size="sm" onClick={() => decide.mutate({ payout_id: p.id, action: "approve" })} disabled={decide.isPending}>
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="destructive"
                        onClick={() => {
                          const note = prompt("Motif du refus (optionnel)") || undefined;
                          decide.mutate({ payout_id: p.id, action: "reject", note });
                        }}
                        disabled={decide.isPending}>
                        <X className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  {p.status === "processing" && (
                    <>
                      <Button size="sm" onClick={() => decide.mutate({ payout_id: p.id, action: "mark_paid" })} disabled={decide.isPending}>
                        Marquer payé
                      </Button>
                      <Button size="sm" variant="destructive"
                        onClick={() => {
                          const note = prompt("Motif de l'échec (les fonds seront rendus)") || undefined;
                          decide.mutate({ payout_id: p.id, action: "mark_failed", note });
                        }}
                        disabled={decide.isPending}>
                        Échec / rembourser
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}


function CredRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-muted/40 p-3">
      <p className="text-xs uppercase text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <code className="select-all font-mono text-lg">{value}</code>
        <Button size="sm" variant="ghost"
          onClick={() => {
            navigator.clipboard.writeText(value).then(
              () => toast.success(`${label} copié`),
              () => toast.error("Copie impossible"),
            );
          }}>
          <Copy className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function WalletsAdminPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminWalletsFns.listAllWallets);
  const txFn = useServerFn(adminWalletsFns.listWalletTransactions);
  const adjustFn = useServerFn(adminWalletsFns.adjustWalletBalance);

  const [search, setSearch] = useState("");
  const [ownerKind, setOwnerKind] = useState<"" | "user" | "cooperative">("");
  const [kind, setKind] = useState<"" | "general" | "sales" | "savings">("");
  const [selected, setSelected] = useState<any | null>(null);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjDir, setAdjDir] = useState<"credit" | "debit">("credit");
  const [adjAmount, setAdjAmount] = useState("");
  const [adjReason, setAdjReason] = useState("");

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["admin-wallets", search, ownerKind, kind],
    queryFn: () => listFn({ data: {
      search: search || undefined,
      owner_kind: ownerKind || undefined,
      kind: kind || undefined,
      limit: 200,
    }}),
  });

  const { data: txs } = useQuery({
    queryKey: ["admin-wallet-tx", selected?.id],
    enabled: !!selected,
    queryFn: () => txFn({ data: { wallet_id: selected.id, limit: 50 } }),
  });

  const adjustMut = useMutation({
    mutationFn: (v: { wallet_id: string; direction: "credit"|"debit"; amount_fcfa: number; reason: string }) =>
      adjustFn({ data: v }),
    onSuccess: () => {
      toast.success("Ajustement enregistré");
      setAdjustOpen(false);
      setAdjAmount(""); setAdjReason("");
      qc.invalidateQueries({ queryKey: ["admin-wallets"] });
      qc.invalidateQueries({ queryKey: ["admin-wallet-tx"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const wallets = (data as any)?.wallets ?? [];
  const totalBalance = (data as any)?.total_balance ?? 0;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <Label className="text-xs">Recherche (nom, email, ID)</Label>
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un utilisateur ou une coopérative…" />
          </div>
          <div>
            <Label className="text-xs">Type propriétaire</Label>
            <select className="block h-9 rounded-md border bg-background px-2 text-sm" value={ownerKind} onChange={(e) => setOwnerKind(e.target.value as any)}>
              <option value="">Tous</option>
              <option value="user">Utilisateur</option>
              <option value="cooperative">Coopérative</option>
            </select>
          </div>
          <div>
            <Label className="text-xs">Nature</Label>
            <select className="block h-9 rounded-md border bg-background px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value as any)}>
              <option value="">Toutes</option>
              <option value="general">Général</option>
              <option value="sales">Ventes</option>
              <option value="savings">Épargne</option>
            </select>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Rafraîchir
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {wallets.length} portefeuille(s) — Solde cumulé : <strong>{fcfa(totalBalance)}</strong>
        </p>
      </Card>

      <Card className="p-0">
        {isLoading ? (
          <p className="p-6 text-sm text-muted-foreground">Chargement…</p>
        ) : wallets.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">Aucun portefeuille trouvé.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Propriétaire</th>
                  <th className="px-3 py-2 text-left">Type</th>
                  <th className="px-3 py-2 text-left">Nature</th>
                  <th className="px-3 py-2 text-right">Solde</th>
                  <th className="px-3 py-2 text-left">Mise à jour</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {wallets.map((w: any) => (
                  <tr key={w.id} className="border-t hover:bg-muted/30">
                    <td className="px-3 py-2">
                      <div className="font-medium">{w.owner_label}</div>
                      {w.owner_email && <div className="text-xs text-muted-foreground">{w.owner_email}</div>}
                    </td>
                    <td className="px-3 py-2"><Badge variant="outline">{w.owner_kind}</Badge></td>
                    <td className="px-3 py-2">{w.label || w.kind}</td>
                    <td className="px-3 py-2 text-right font-semibold">{fcfa(w.balance_fcfa)}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{dateShort(w.updated_at)}</td>
                    <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
                      <Button size="sm" variant="outline" onClick={() => setSelected(w)}>Détails</Button>
                      <Button size="sm" onClick={() => { setSelected(w); setAdjustOpen(true); setAdjDir("credit"); }}>
                        Ajuster
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Details drawer */}
      <Dialog open={!!selected && !adjustOpen} onOpenChange={(v) => { if (!v) setSelected(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Wallet className="h-5 w-5 text-primary" />
              Portefeuille — {selected?.owner_label}
            </DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Nature :</span> <strong>{selected.label || selected.kind}</strong></div>
                <div><span className="text-muted-foreground">Solde :</span> <strong>{fcfa(selected.balance_fcfa)}</strong></div>
                <div className="col-span-2"><span className="text-muted-foreground">ID :</span> <code className="text-xs">{selected.id}</code></div>
              </div>
              <div>
                <h4 className="mb-2 text-sm font-semibold">Transactions récentes</h4>
                {!txs || (txs as any[]).length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucune transaction.</p>
                ) : (
                  <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border text-sm">
                    {(txs as any[]).map((t) => (
                      <li key={t.id} className="flex items-center justify-between px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {t.direction === "credit" ? "+" : "−"}{fcfa(t.amount_fcfa)} · {t.category}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {dateShort(t.created_at)} · {t.description || "—"}
                          </p>
                        </div>
                        <Badge variant={t.status === "completed" ? "default" : "outline"}>{t.status}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelected(null)}>Fermer</Button>
            {selected && <Button onClick={() => setAdjustOpen(true)}>Nouvel ajustement</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Adjust dialog */}
      <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajuster le portefeuille</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {selected.owner_label} — {selected.label || selected.kind} · Solde actuel <strong>{fcfa(selected.balance_fcfa)}</strong>
              </p>
              <div>
                <Label className="text-xs">Sens</Label>
                <div className="mt-1 flex gap-2">
                  <Button type="button" size="sm" variant={adjDir === "credit" ? "default" : "outline"} onClick={() => setAdjDir("credit")}>Créditer (+)</Button>
                  <Button type="button" size="sm" variant={adjDir === "debit" ? "default" : "outline"} onClick={() => setAdjDir("debit")}>Débiter (−)</Button>
                </div>
              </div>
              <div>
                <Label className="text-xs">Montant (FCFA)</Label>
                <Input type="number" min="1" value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} placeholder="Ex. 5000" />
              </div>
              <div>
                <Label className="text-xs">Motif (obligatoire, tracé au grand livre)</Label>
                <Textarea value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Ex. Correction suite à erreur de paiement #123" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjustOpen(false)}>Annuler</Button>
            <Button
              disabled={adjustMut.isPending || !selected || !adjReason.trim() || !Number(adjAmount)}
              onClick={() => selected && adjustMut.mutate({
                wallet_id: selected.id,
                direction: adjDir,
                amount_fcfa: Math.floor(Number(adjAmount)),
                reason: adjReason.trim(),
              })}
            >
              {adjustMut.isPending ? "Enregistrement…" : "Valider l'ajustement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdminNotificationComposer({ users, orders, coops }: { users: any[]; orders: any[]; coops: any[] }) {
  const [target, setTarget] = useState<"order" | "listing" | "coop" | "custom">("order");
  const [targetId, setTargetId] = useState("");
  const [recipient, setRecipient] = useState<"user" | "all-buyers" | "all-sellers" | "all-admins">("user");
  const [recipientId, setRecipientId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [customLink, setCustomLink] = useState("");
  const [sending, setSending] = useState(false);

  const link = target === "custom" ? customLink
    : target === "order" && targetId ? `/orders/${targetId}`
    : target === "listing" && targetId ? `/listings/${targetId}`
    : target === "coop" && targetId ? `/cooperatives/${targetId}`
    : "";

  const send = async () => {
    if (!title.trim() || !body.trim()) return toast.error("Titre et message requis");
    if (target !== "custom" && !targetId) return toast.error("Sélectionnez la cible");

    setSending(true);
    try {
      let recipientIds: string[] = [];
      if (recipient === "user") {
        if (!recipientId) throw new Error("Choisissez un destinataire");
        recipientIds = [recipientId];
      } else {
        const role = recipient === "all-admins" ? "admin" : recipient === "all-sellers" ? "farmer" : "customer";
        const { data } = await supabase.from("user_roles").select("user_id").eq("role", role);
        recipientIds = (data ?? []).map((r: any) => r.user_id);
      }
      const rows = recipientIds.map((uid) => ({ user_id: uid, title: title.trim(), body: body.trim(), link: link || null }));
      const { error } = await supabase.from("notifications").insert(rows);
      if (error) throw error;
      toast.success(`Notification envoyée à ${recipientIds.length} utilisateur(s)`);
      setTitle(""); setBody(""); setTargetId(""); setCustomLink(""); setRecipientId("");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="max-w-3xl p-6 space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold flex items-center gap-2"><Radio className="h-5 w-5 text-primary" />Composer une notification</h2>
        <p className="text-sm text-muted-foreground">Le lien pointe directement vers l'élément concerné (commande, annonce, coopérative) au lieu du CMS.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Type de cible</Label>
          <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={target} onChange={(e) => { setTarget(e.target.value as any); setTargetId(""); }}>
            <option value="order">Commande</option>
            <option value="listing">Annonce</option>
            <option value="coop">Coopérative</option>
            <option value="custom">Lien personnalisé</option>
          </select>
        </div>
        <div>
          <Label>Élément</Label>
          {target === "order" && (
            <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              <option value="">— Choisir une commande —</option>
              {orders.slice(0, 100).map((o: any) => (
                <option key={o.id} value={o.id}>#{o.id.slice(0, 8)} — {o.total_cfa} FCFA ({o.status})</option>
              ))}
            </select>
          )}
          {target === "coop" && (
            <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              <option value="">— Choisir une coopérative —</option>
              {coops.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          {target === "listing" && (
            <Input placeholder="ID de l'annonce (UUID)" value={targetId} onChange={(e) => setTargetId(e.target.value)} />
          )}
          {target === "custom" && (
            <Input placeholder="/route/personnalisee" value={customLink} onChange={(e) => setCustomLink(e.target.value)} />
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Destinataires</Label>
          <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={recipient} onChange={(e) => { setRecipient(e.target.value as any); setRecipientId(""); }}>
            <option value="user">Un utilisateur</option>
            <option value="all-buyers">Tous les clients</option>
            <option value="all-sellers">Tous les producteurs</option>
            <option value="all-admins">Tous les admins</option>
          </select>
        </div>
        {recipient === "user" && (
          <div>
            <Label>Utilisateur</Label>
            <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={recipientId} onChange={(e) => setRecipientId(e.target.value)}>
              <option value="">— Choisir —</option>
              {users.slice(0, 200).map((u: any) => (
                <option key={u.id} value={u.id}>{u.full_name || u.email || u.id.slice(0, 8)}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div><Label>Titre</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. Mise à jour importante" /></div>
      <div><Label>Message</Label><Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Contenu de la notification" /></div>

      {link && (
        <div className="rounded-lg bg-muted/40 p-3 text-xs">
          <span className="font-medium">Lien généré :</span> <code>{link}</code>
        </div>
      )}

      <Button onClick={send} disabled={sending}>{sending ? "Envoi…" : "Envoyer la notification"}</Button>
    </Card>
  );
}

function CoopApplicationsPanel() {
  const qc = useQueryClient();
  const { data: apps = [], isLoading } = useQuery({
    queryKey: ["admin-coop-applications"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cooperative_applications")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { user } = useAuth();
  const [importing, setImporting] = useState(false);

  const { data: coops = [] } = useQuery({
    queryKey: ["admin-coops-export"],
    queryFn: async () => {
      const { data } = await supabase
        .from("cooperatives")
        .select("id, name, entity_type, region, department, commune, country, contact_phone, filieres, commission_pct, created_at")
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const IMPORT_HEADERS = [
    "legal_name", "entity_type", "region", "department", "commune", "country",
    "filieres", "member_count", "representative_name", "representative_phone",
    "representative_email", "registration_number", "description",
  ];

  const appRows = (list: any[]) =>
    list.map((a) => ({
      nom_legal: a.legal_name,
      type: a.entity_type,
      statut: a.status,
      region: a.region ?? "",
      departement: a.department ?? "",
      commune: a.commune ?? "",
      pays: a.country ?? "",
      filieres: (a.filieres ?? []).join(", "),
      membres_declares: a.member_count ?? "",
      membres_importes: Array.isArray(a.members_roster) ? a.members_roster.length : 0,
      representant: a.representative_name,
      telephone: a.representative_phone,
      email: a.representative_email,
      n_enregistrement: a.registration_number ?? "",
      note_admin: a.admin_note ?? "",
      cree_le: a.created_at,
      valide_le: a.reviewed_at ?? "",
    }));

  const coopRows = () =>
    coops.map((c: any) => ({
      nom: c.name,
      type: c.entity_type,
      region: c.region ?? "",
      departement: c.department ?? "",
      commune: c.commune ?? "",
      pays: c.country ?? "",
      telephone: c.contact_phone ?? "",
      filieres: (c.filieres ?? []).join(", "),
      commission_pct: c.commission_pct,
      cree_le: c.created_at,
    }));

  const exportRoster = (a: any, format: "csv" | "xlsx") => {
    const rows = (Array.isArray(a.members_roster) ? a.members_roster : []) as any[];
    if (rows.length === 0) return toast.error("Aucun membre importé pour ce dossier");
    const name = `membres-${a.legal_name.replace(/\W+/g, "-").toLowerCase()}`;
    format === "csv" ? exportCsv(rows, `${name}.csv`) : exportXlsx(rows, `${name}.xlsx`, "Membres");
  };

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setImporting(true);
    try {
      const rows = await parseSheetFile(file);
      const payload = rows
        .filter((r) => (r["legal_name"] ?? r["nom_legal"] ?? r["nom"] ?? "").trim())
        .slice(0, 300)
        .map((r) => ({
          applicant_id: user.id,
          legal_name: (r["legal_name"] ?? r["nom_legal"] ?? r["nom"] ?? "").trim(),
          entity_type: (r["entity_type"] ?? r["type"] ?? "cooperative").trim() || "cooperative",
          description: r["description"] || null,
          region: r["region"] || null,
          department: r["department"] ?? r["departement"] ?? null,
          commune: r["commune"] || null,
          country: r["country"] ?? r["pays"] ?? "Cameroun",
          filieres: (r["filieres"] ?? "").split(/[,;]/).map((s) => s.trim()).filter(Boolean),
          member_count: r["member_count"] ? Number(r["member_count"]) : null,
          representative_name: (r["representative_name"] ?? r["representant"] ?? "—").trim(),
          representative_phone: (r["representative_phone"] ?? r["telephone"] ?? "—").trim(),
          representative_email: (r["representative_email"] ?? r["email"] ?? "—").trim(),
          registration_number: r["registration_number"] || null,
        }));
      if (payload.length === 0) throw new Error("Aucune ligne exploitable (colonne legal_name requise)");
      const { error } = await supabase.from("cooperative_applications").insert(payload);
      if (error) throw error;
      toast.success(`${payload.length} coopérative(s) importée(s) — à approuver ci-dessous`);
      qc.invalidateQueries({ queryKey: ["admin-coop-applications"] });
    } catch (err: any) {
      toast.error(err?.message ?? "Import impossible");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  const pending = apps.filter((a: any) => a.status === "pending");


  const review = async (id: string, status: "approved" | "rejected", legal_name: string) => {
    let note: string | null = null;
    if (status === "rejected") {
      note = prompt(`Motif du refus pour "${legal_name}" :`) || "";
      if (!note) return;
    } else {
      if (!confirm(`Approuver la demande de "${legal_name}" ? La coopérative sera créée et activée.`)) return;
    }
    const { error } = await supabase
      .from("cooperative_applications")
      .update({ status, admin_note: note })
      .eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(status === "approved" ? "Coopérative approuvée et activée" : "Demande refusée");
    qc.invalidateQueries({ queryKey: ["admin-coop-applications"] });
    qc.invalidateQueries({ queryKey: ["admin-coops"] });
  };

  const signedUrl = async (path: string) => {
    const { data } = await supabase.storage.from("kyc-documents").createSignedUrl(path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold">Demandes KYC coopératives</h2>
          <p className="text-sm text-muted-foreground">
            Dossiers soumis via{" "}
            <Link to="/form" className="font-medium text-primary underline">/form</Link>{" "}
            (adhésion des coopératives). À l'approbation, la coopérative est créée et son représentant reçoit le rôle
            « coopérative » pour ajouter des produits.
          </p>
        </div>
        <Badge variant="secondary">{pending.length} en attente</Badge>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
        <span className="mr-1 text-xs font-semibold uppercase text-muted-foreground">CMS données</span>
        <Button size="sm" variant="outline" onClick={() => exportCsv(appRows(apps), "demandes-cooperatives.csv")}>
          <Download className="mr-1 h-3 w-3" />Demandes CSV
        </Button>
        <Button size="sm" variant="outline" onClick={() => exportXlsx(appRows(apps), "demandes-cooperatives.xlsx", "Demandes")}>
          <Download className="mr-1 h-3 w-3" />Demandes Excel
        </Button>
        <Button size="sm" variant="outline" onClick={() => exportCsv(coopRows(), "cooperatives.csv")}>
          <Download className="mr-1 h-3 w-3" />Coops CSV
        </Button>
        <Button size="sm" variant="outline" onClick={() => exportXlsx(coopRows(), "cooperatives.xlsx", "Cooperatives")}>
          <Download className="mr-1 h-3 w-3" />Coops Excel
        </Button>
        <Button size="sm" variant="outline" onClick={() => downloadTemplate(IMPORT_HEADERS, "modele-import-cooperatives.xlsx")}>
          Modèle d'import
        </Button>
        <div className="flex items-center gap-2">
          <Input type="file" accept=".csv,.xlsx,.xls" className="h-8 max-w-[220px] text-xs" onChange={onImport} disabled={importing} />
          {importing && <RefreshCw className="h-3 w-3 animate-spin text-primary" />}
        </div>
        <Button size="sm" variant="secondary" asChild>
          <Link to="/form">Formulaire d'adhésion</Link>
        </Button>
      </div>

      {isLoading ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Chargement…</p>
      ) : apps.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Aucune demande.</p>
      ) : (
        <ul className="space-y-3">
          {apps.map((a: any) => (
            <li key={a.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{a.legal_name}</p>
                    <Badge variant="outline" className="text-xs">{a.entity_type}</Badge>
                    {a.status === "pending" && <Badge variant="secondary">En attente</Badge>}
                    {a.status === "approved" && <Badge className="bg-primary text-primary-foreground">Approuvée</Badge>}
                    {a.status === "rejected" && <Badge variant="destructive">Refusée</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {a.representative_name} · {a.representative_phone} · {a.representative_email}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[a.region, a.department, a.commune, a.country].filter(Boolean).join(" · ")}
                    {a.member_count ? ` · ${a.member_count} membres` : ""}
                  </p>
                  {a.filieres?.length > 0 && (
                    <p className="mt-1 text-xs">Filières : {a.filieres.join(", ")}</p>
                  )}
                  {a.description && <p className="mt-1 text-xs italic text-muted-foreground line-clamp-2">{a.description}</p>}
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    {a.id_doc_url && <button className="underline" onClick={() => signedUrl(a.id_doc_url)}>Voir pièce d'identité</button>}
                    {a.registration_doc_url && <button className="underline" onClick={() => signedUrl(a.registration_doc_url)}>Voir enregistrement</button>}
                    {a.registration_number && <span className="text-muted-foreground">N° : {a.registration_number}</span>}
                    {Array.isArray(a.members_roster) && a.members_roster.length > 0 && (
                      <>
                        <span className="text-muted-foreground">
                          {a.members_roster.length} membre(s) importé(s)
                        </span>
                        <button className="underline" onClick={() => exportRoster(a, "csv")}>Membres CSV</button>
                        <button className="underline" onClick={() => exportRoster(a, "xlsx")}>Membres Excel</button>
                      </>
                    )}
                  </div>

                  {a.admin_note && <p className="mt-1 text-xs italic text-destructive">Note admin : {a.admin_note}</p>}
                </div>
                {a.status === "pending" && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => review(a.id, "approved", a.legal_name)}>
                      <Check className="mr-1 h-3 w-3" />Approuver
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => review(a.id, "rejected", a.legal_name)}>
                      <X className="mr-1 h-3 w-3" />Refuser
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function NotchpayEventsCard() {
  const [filter, setFilter] = useState("");
  const listFn = useServerFn(listNotchpayEvents);
  const { data: events = [], refetch, isFetching } = useQuery({
    queryKey: ["notchpay-events", filter],
    queryFn: async () => listFn({ data: { reference: filter.trim() || undefined, limit: 300 } }),
    refetchInterval: 15_000,
  });

  // Group by reference to compute latency init → finalize
  const groups = new Map<string, any[]>();
  for (const e of events as any[]) {
    const arr = groups.get(e.reference) ?? [];
    arr.push(e);
    groups.set(e.reference, arr);
  }
  const refs = Array.from(groups.entries()).map(([ref, evs]) => {
    const sorted = evs.slice().sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    const init = sorted.find((e: any) => e.event === "initialize.request");
    const finalized = sorted.find((e: any) => e.event.startsWith("finalize."));
    const totalMs = init && finalized
      ? new Date(finalized.created_at).getTime() - new Date(init.created_at).getTime()
      : null;
    return { ref, sorted, totalMs, finalOutcome: finalized?.event.replace("finalize.", "") ?? null };
  });

  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Journal NotchPay</h3>
          <p className="text-xs text-muted-foreground">
            initialize → trx_ref → webhook → finalize (rafraîchi 15 s). Vise &lt; 60 s init → finalize.
          </p>
        </div>
        <div className="flex gap-2">
          <Input value={filter} onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrer par référence (ord_… / wal_…)" className="h-8 w-72" />
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>Actualiser</Button>
        </div>
      </div>

      {refs.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">Aucun événement.</p>
      ) : (
        <div className="space-y-4">
          {refs.map(({ ref, sorted, totalMs, finalOutcome }) => (
            <div key={ref} className="rounded-lg border p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <code className="text-xs">{ref}</code>
                <div className="flex items-center gap-2 text-xs">
                  {finalOutcome && (
                    <Badge variant={finalOutcome === "completed" ? "default" : finalOutcome === "failed" ? "destructive" : "secondary"}>
                      {finalOutcome}
                    </Badge>
                  )}
                  {totalMs !== null && (
                    <span className={totalMs < 60_000 ? "text-emerald-600" : "text-amber-600"}>
                      total {(totalMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>
              </div>
              <ol className="space-y-1 text-xs">
                {sorted.map((e: any) => (
                  <li key={e.id} className="flex flex-wrap items-baseline gap-2 border-l-2 border-muted pl-2">
                    <span className="tabular-nums text-muted-foreground">
                      {new Date(e.created_at).toLocaleTimeString("fr-FR", { hour12: false })}
                      .{String(new Date(e.created_at).getMilliseconds()).padStart(3, "0")}
                    </span>
                    <span className="font-medium">{e.event}</span>
                    <span className="text-muted-foreground">[{e.source}]</span>
                    {e.http_status ? <span className="text-muted-foreground">HTTP {e.http_status}</span> : null}
                    {e.latency_ms ? <span className="text-muted-foreground">{e.latency_ms} ms</span> : null}
                    {e.message ? <span className="truncate">— {e.message}</span> : null}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}


const ALL_ROLES = ["customer", "farmer", "cooperative", "transformer", "transporter", "institution", "admin"] as const;

function UsersAdminPanel({
  adminUsers, roleMut, currentUserId, onRefresh,
}: { adminUsers: any[]; roleMut: any; currentUserId?: string; onRefresh: () => void }) {
  const inviteFn = useServerFn(adminInviteUser);
  const banFn = useServerFn(adminSetUserBanned);
  const delFn = useServerFn(adminDeleteUser);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<(typeof ALL_ROLES)[number]>("customer");
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = adminUsers.filter((u: any) => {
    if (!q.trim()) return true;
    const s = q.toLowerCase();
    return (u.email ?? "").toLowerCase().includes(s) || (u.full_name ?? "").toLowerCase().includes(s);
  });

  const invite = async () => {
    if (!email) return toast.error("Email requis");
    try {
      setBusyId("__invite");
      await inviteFn({ data: { email, full_name: fullName || undefined, roles: [role] } });
      toast.success("Invitation envoyée");
      setEmail(""); setFullName("");
      onRefresh();
    } catch (e: any) { toast.error(e.message ?? "Échec"); }
    finally { setBusyId(null); }
  };

  const act = async (fn: () => Promise<void>, id: string) => {
    try { setBusyId(id); await fn(); onRefresh(); }
    catch (e: any) { toast.error(e.message ?? "Échec"); }
    finally { setBusyId(null); }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="mb-3 font-display text-sm font-bold">Inviter / créer un compte</h3>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_160px_auto]">
          <Input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" />
          <Input placeholder="Nom complet (optionnel)" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <select className="rounded-md border px-3 py-2 text-sm" value={role} onChange={(e) => setRole(e.target.value as any)}>
            {ALL_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <Button onClick={invite} disabled={busyId === "__invite"}>
            <Plus className="mr-1 h-4 w-4" /> Inviter
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Un email d'invitation est envoyé. Le rôle sélectionné est appliqué automatiquement.</p>
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <Input placeholder="Rechercher un utilisateur…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
          <span className="text-xs text-muted-foreground">{filtered.length} / {adminUsers.length}</span>
        </div>
        {filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Aucun utilisateur.</p>
        ) : (
          <ul className="divide-y">
            {filtered.map((u: any) => {
              const isSelf = u.id === currentUserId;
              const banned = !!u.banned_until || !!u.disabled;
              return (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{u.full_name || u.email} {isSelf && <Badge variant="outline" className="ml-1 text-xs">vous</Badge>}</p>
                    <p className="text-xs text-muted-foreground">{u.email}{u.phone && ` · ${u.phone}`}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ALL_ROLES.map((r) => {
                      const active = (u.roles ?? []).includes(r);
                      return (
                        <label key={r} className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs ${active ? "border-primary bg-primary/5" : "border-border"}`}>
                          <Switch
                            checked={active}
                            disabled={roleMut.isPending}
                            onCheckedChange={(v) => roleMut.mutate({ user_id: u.id, role: r, action: v ? "grant" : "revoke" })}
                          />
                          <span className={active ? "font-medium" : "text-muted-foreground"}>{r}</span>
                        </label>
                      );
                    })}
                    {!isSelf && (
                      <>
                        <Button
                          size="sm" variant="outline"
                          disabled={busyId === u.id}
                          onClick={() => act(async () => {
                            await banFn({ data: { user_id: u.id, banned: !banned } });
                            toast.success(banned ? "Compte réactivé" : "Compte désactivé");
                          }, u.id)}
                        >
                          {banned ? "Réactiver" : "Désactiver"}
                        </Button>
                        <Button
                          size="sm" variant="destructive"
                          disabled={busyId === u.id}
                          onClick={() => {
                            if (!confirm(`Supprimer définitivement ${u.email} ?`)) return;
                            void act(async () => {
                              await delFn({ data: { user_id: u.id } });
                              toast.success("Utilisateur supprimé");
                            }, u.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

