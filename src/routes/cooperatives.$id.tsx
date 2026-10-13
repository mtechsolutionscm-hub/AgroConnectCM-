import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Users, MapPin, Check, X, LogOut, Percent, Wallet, PiggyBank, HandCoins, ShieldCheck, Repeat, Package, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { fcfa, dateShort } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { updateCoopCommission } from "@/lib/admin.functions";

export const Route = createFileRoute("/cooperatives/$id")({
  staticData: { sitemap: false },
  component: CoopDetail,
});

type CoopRole = "president" | "treasurer" | "secretary" | "member";
const ROLE_LABELS: Record<CoopRole, string> = {
  president: "Président·e",
  treasurer: "Trésorier·ère",
  secretary: "Secrétaire",
  member: "Membre",
};

function CoopDetail() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const updateCommFn = useServerFn(updateCoopCommission);

  const { data: coop } = useQuery({
    queryKey: ["coop", id],
    queryFn: async () => (await supabase.from("cooperatives").select("*").eq("id", id).maybeSingle()).data,
  });

  const { data: members = [] } = useQuery({
    queryKey: ["coop-members", id],
    queryFn: async () => {
      const { data } = await supabase.from("cooperative_members")
        .select("id, user_id, joined_at, role, removed_at")
        .eq("cooperative_id", id).is("removed_at", null);
      return data ?? [];
    },
  });

  const memberIds = members.map((m: any) => m.user_id);
  const { data: profilesMap = new Map() } = useQuery({
    queryKey: ["coop-member-profiles", id, memberIds.join(",")],
    enabled: memberIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("id, full_name, email").in("id", memberIds);
      return new Map((data ?? []).map((p: any) => [p.id, p]));
    },
  });

  const { data: requests = [] } = useQuery({
    queryKey: ["coop-requests", id, user?.id],
    enabled: !!user && !!coop && coop.owner_id === user.id,
    queryFn: async () => (await supabase.from("cooperative_join_requests")
      .select("id, user_id, status, message, created_at")
      .eq("cooperative_id", id).eq("status", "pending")).data ?? [],
  });

  const { data: listings = [] } = useQuery({
    queryKey: ["coop-listings", id],
    queryFn: async () => (await supabase.from("listings").select("*")
      .eq("cooperative_id", id).eq("is_active", true).limit(20)).data ?? [],
  });

  const { data: myReq } = useQuery({
    queryKey: ["coop-my-req", id, user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase.from("cooperative_join_requests")
      .select("id, status").eq("cooperative_id", id).eq("user_id", user!.id).maybeSingle()).data,
  });

  const { data: coopWallet } = useQuery({
    queryKey: ["coop-wallet", id],
    queryFn: async () => (await supabase.from("wallets").select("*")
      .eq("owner_kind", "cooperative").eq("owner_id", id).eq("kind", "general").maybeSingle()).data,
  });

  const { data: contribs = [] } = useQuery({
    queryKey: ["coop-contribs", id],
    queryFn: async () => (await supabase.from("coop_contributions")
      .select("*").eq("cooperative_id", id)
      .order("created_at", { ascending: false }).limit(100)).data ?? [],
  });

  const { data: distribs = [] } = useQuery({
    queryKey: ["coop-distribs", id],
    queryFn: async () => (await supabase.from("coop_distributions")
      .select("*").eq("cooperative_id", id)
      .order("created_at", { ascending: false }).limit(50)).data ?? [],
  });

  const me = user ? members.find((m: any) => m.user_id === user.id) : null;
  const isMember = !!me;
  const isOwner = user && coop && coop.owner_id === user.id;
  const myRole: CoopRole | null = (me?.role as CoopRole) ?? (isOwner ? "president" : null);
  const isOfficer = isOwner || (myRole && ["president", "treasurer", "secretary"].includes(myRole));

  const requestJoin = async () => {
    if (!user) return;
    const { error } = await supabase.from("cooperative_join_requests")
      .insert({ cooperative_id: id, user_id: user.id, message: msg });
    if (error) return toast.error(error.message);
    toast.success("Demande envoyée !");
    qc.invalidateQueries({ queryKey: ["coop-my-req"] });
  };

  const decide = async (reqId: string, status: "approved" | "rejected") => {
    const { error } = await supabase.from("cooperative_join_requests").update({ status }).eq("id", reqId);
    if (error) return toast.error(error.message);
    toast.success(status === "approved" ? "Membre accepté" : "Refusé");
    qc.invalidateQueries({ queryKey: ["coop-requests"] });
    qc.invalidateQueries({ queryKey: ["coop-members"] });
  };

  const leave = async () => {
    if (!user) return;
    await supabase.from("cooperative_members").delete().eq("cooperative_id", id).eq("user_id", user.id);
    toast.success("Vous avez quitté la coopérative");
    qc.invalidateQueries({ queryKey: ["coop-members"] });
  };

  const changeRole = async (memberRowId: string, role: CoopRole) => {
    const { error } = await supabase.from("cooperative_members").update({ role }).eq("id", memberRowId);
    if (error) return toast.error(error.message);
    toast.success("Rôle mis à jour");
    qc.invalidateQueries({ queryKey: ["coop-members"] });
  };

  const removeMember = async (memberRowId: string) => {
    if (!confirm("Retirer ce membre ?")) return;
    const { error } = await supabase.from("cooperative_members")
      .update({ removed_at: new Date().toISOString(), removed_reason: "Retiré par un dirigeant" }).eq("id", memberRowId);
    if (error) return toast.error(error.message);
    toast.success("Membre retiré");
    qc.invalidateQueries({ queryKey: ["coop-members"] });
  };

  if (!coop) return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;

  const totalContribs = contribs.reduce((s: number, c: any) => s + Number(c.amount_fcfa || 0), 0);

  return (
    <div className="container-app py-10">
      <Link to="/cooperatives" className="text-sm text-muted-foreground hover:text-primary">← Toutes les coopératives</Link>

      <Card className="mt-4 overflow-hidden p-0">
        <div className="bg-gradient-to-br from-primary to-forest p-8 text-cream">
          <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-cream/15 backdrop-blur">
            <Users className="h-7 w-7" />
          </div>
          <h1 className="font-display text-3xl font-black">{coop.name}</h1>
          <p className="mt-2 text-cream/80">{coop.description}</p>
          <div className="mt-4 flex flex-wrap gap-4 text-sm text-cream/70">
            {(coop.region || coop.country) && (
              <span className="flex items-center gap-1"><MapPin className="h-4 w-4" /> {[coop.region, coop.country].filter(Boolean).join(", ")}</span>
            )}
            <span>{members.length} membre{members.length > 1 ? "s" : ""}</span>
            {myRole && <Badge className="bg-cream/20 text-cream">{ROLE_LABELS[myRole]}</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border/50 p-4">
          {isOwner ? (
            <Badge className="bg-gold/20 text-gold-foreground">Vous êtes propriétaire</Badge>
          ) : isMember ? (
            <Button variant="outline" size="sm" onClick={leave}><LogOut className="mr-1 h-4 w-4" />Quitter</Button>
          ) : myReq ? (
            <Badge>{myReq.status === "pending" ? "Demande en attente" : `Demande ${myReq.status}`}</Badge>
          ) : user ? (
            <div className="flex flex-1 gap-2">
              <Textarea rows={1} placeholder="Message (optionnel)" value={msg} onChange={(e) => setMsg(e.target.value)} className="min-h-9" />
              <Button onClick={requestJoin}>Demander à rejoindre</Button>
            </div>
          ) : (
            <Button asChild><Link to="/auth">Se connecter pour rejoindre</Link></Button>
          )}
        </div>
      </Card>

      <Tabs defaultValue="overview" className="mt-6">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="overview">Vue d'ensemble</TabsTrigger>
          <TabsTrigger value="members"><Users className="mr-1 h-4 w-4" />Membres</TabsTrigger>
          {isMember && <TabsTrigger value="listings"><Package className="mr-1 h-4 w-4" />Annonces</TabsTrigger>}
          {isMember && <TabsTrigger value="wallet"><Wallet className="mr-1 h-4 w-4" />Trésorerie</TabsTrigger>}
          {isMember && <TabsTrigger value="distrib"><HandCoins className="mr-1 h-4 w-4" />Distributions</TabsTrigger>}
          {isMember && <TabsTrigger value="tontines"><Repeat className="mr-1 h-4 w-4" />Tontines</TabsTrigger>}
          {isOwner && <TabsTrigger value="admin"><ShieldCheck className="mr-1 h-4 w-4" />Paramètres</TabsTrigger>}
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 font-display text-lg font-bold">Produits de la coopérative</h2>
              {listings.length === 0 ? <p className="text-sm text-muted-foreground">Aucune annonce.</p> : (
                <ul className="space-y-2">
                  {listings.map((l: any) => (
                    <li key={l.id}>
                      <Link to="/listings/$id" params={{ id: l.id }} className="flex items-center justify-between rounded-lg bg-muted/30 p-3 hover:bg-muted">
                        <div>
                          <p className="font-medium">{l.title}</p>
                          <p className="text-xs text-muted-foreground">{l.stock} en stock</p>
                        </div>
                        <span className="font-display font-bold text-primary">{fcfa(l.price_cfa)}/{l.unit}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5">
              <h2 className="mb-3 font-display text-lg font-bold">Chiffres clés</h2>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-muted/30 p-3">
                  <dt className="text-xs text-muted-foreground">Trésorerie</dt>
                  <dd className="text-lg font-bold text-primary">{fcfa(Number(coopWallet?.balance_fcfa ?? 0))}</dd>
                </div>
                <div className="rounded-lg bg-muted/30 p-3">
                  <dt className="text-xs text-muted-foreground">Cotisations cumulées</dt>
                  <dd className="text-lg font-bold">{fcfa(totalContribs)}</dd>
                </div>
                <div className="rounded-lg bg-muted/30 p-3">
                  <dt className="text-xs text-muted-foreground">Membres actifs</dt>
                  <dd className="text-lg font-bold">{members.length}</dd>
                </div>
                <div className="rounded-lg bg-muted/30 p-3">
                  <dt className="text-xs text-muted-foreground">Distributions</dt>
                  <dd className="text-lg font-bold">{distribs.length}</dd>
                </div>
              </dl>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="members" className="mt-6 space-y-4">
          {isOwner && requests.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-3 font-display text-lg font-bold">Demandes en attente ({requests.length})</h2>
              <ul className="space-y-2">
                {requests.map((r: any) => (
                  <li key={r.id} className="flex items-center justify-between rounded-lg bg-muted/40 p-3">
                    <div>
                      <p className="font-medium">Membre {r.user_id.slice(0, 8)}</p>
                      {r.message && <p className="text-sm text-muted-foreground">{r.message}</p>}
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" onClick={() => decide(r.id, "approved")}><Check className="h-4 w-4" /></Button>
                      <Button size="sm" variant="outline" onClick={() => decide(r.id, "rejected")}><X className="h-4 w-4" /></Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="p-5">
            <h2 className="mb-3 font-display text-lg font-bold">Membres ({members.length})</h2>
            {members.length === 0 ? <p className="text-sm text-muted-foreground">Aucun membre pour l'instant.</p> : (
              <ul className="divide-y divide-border">
                {members.map((m: any) => {
                  const p = (profilesMap as Map<string, any>).get(m.user_id);
                  const label = p?.full_name || p?.email || `Membre ${m.user_id.slice(0, 8)}`;
                  return (
                    <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary">
                        {label.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">{label}</p>
                        <p className="text-xs text-muted-foreground">
                          {ROLE_LABELS[(m.role as CoopRole) ?? "member"]} · depuis {dateShort(m.joined_at)}
                        </p>
                      </div>
                      {isOfficer && m.user_id !== coop.owner_id && (
                        <div className="flex items-center gap-1">
                          <Select value={m.role ?? "member"} onValueChange={(v) => changeRole(m.id, v as CoopRole)}>
                            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {(Object.keys(ROLE_LABELS) as CoopRole[]).map((r) => (
                                <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button variant="ghost" size="icon" onClick={() => removeMember(m.id)}><X className="h-4 w-4" /></Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </TabsContent>

        {isMember && (
          <TabsContent value="wallet" className="mt-6">
            <CoopWalletTab coopId={id} balance={Number(coopWallet?.balance_fcfa ?? 0)} contribs={contribs}
              isOfficer={!!isOfficer} members={members} profilesMap={profilesMap as Map<string, any>}
              onDone={() => {
                qc.invalidateQueries({ queryKey: ["coop-wallet", id] });
                qc.invalidateQueries({ queryKey: ["coop-contribs", id] });
              }} />
          </TabsContent>
        )}

        {isMember && (
          <TabsContent value="distrib" className="mt-6">
            <CoopDistribTab
              coopId={id}
              distribs={distribs}
              balance={Number(coopWallet?.balance_fcfa ?? 0)}
              isOfficer={!!isOfficer}
              onDone={() => {
                qc.invalidateQueries({ queryKey: ["coop-distribs", id] });
                qc.invalidateQueries({ queryKey: ["coop-wallet", id] });
              }}
            />
          </TabsContent>
        )}

        {isMember && (
          <TabsContent value="tontines" className="mt-6">
            <CoopTontinesTab coopId={id} isOfficer={!!isOfficer} members={members} profilesMap={profilesMap as Map<string, any>} />
          </TabsContent>
        )}

        {isMember && (
          <TabsContent value="listings" className="mt-6">
            <CoopListingsTab coopId={id} isOfficer={!!isOfficer} />
          </TabsContent>
        )}

        {isOwner && (
          <TabsContent value="admin" className="mt-6">
            <CoopCommissionCard
              initial={Number(coop.commission_pct ?? 0)}
              onSave={async (v: number) => {
                await updateCommFn({ data: { coop_id: coop.id, commission_pct: v } });
                toast.success("Commission mise à jour");
                qc.invalidateQueries({ queryKey: ["coop", id] });
              }}
            />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function CoopWalletTab({ coopId, balance, contribs, isOfficer, members, profilesMap, onDone }: {
  coopId: string; balance: number; contribs: any[]; isOfficer: boolean;
  members: any[]; profilesMap: Map<string, any>; onDone: () => void;
}) {
  const [amount, setAmount] = useState("5000");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Officer withdrawal state
  const [wAmount, setWAmount] = useState("");
  const [wNote, setWNote] = useState("");
  const [wTarget, setWTarget] = useState<string>("");
  const [withdrawing, setWithdrawing] = useState(false);

  const contribute = async () => {
    const n = Number(amount);
    if (!n || n <= 0) return toast.error("Montant invalide");
    setSaving(true);
    const { error } = await supabase.rpc("coop_contribute" as any, { _coop: coopId, _amount: n, _note: note || null });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Cotisation enregistrée");
    setAmount("5000"); setNote("");
    onDone();
  };

  const withdraw = async () => {
    const n = Number(wAmount);
    if (!n || n <= 0) return toast.error("Montant invalide");
    if (n > balance) return toast.error("Trésorerie insuffisante");
    if (!wTarget) return toast.error("Choisir un bénéficiaire");
    if (!confirm(`Verser ${fcfa(n)} au membre sélectionné ?`)) return;
    setWithdrawing(true);
    const { error } = await supabase.rpc("coop_wallet_withdraw" as any,
      { _coop: coopId, _to_user: wTarget, _amount: n, _note: wNote || null });
    setWithdrawing(false);
    if (error) return toast.error(error.message);
    toast.success("Versement effectué");
    setWAmount(""); setWNote(""); setWTarget("");
    onDone();
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
            <PiggyBank className="h-5 w-5 text-primary" />Cotiser (dépôt)
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Trésorerie actuelle : <span className="font-bold text-primary">{fcfa(balance)}</span>.
            Le montant est débité de votre portefeuille personnel.
          </p>
          <div className="space-y-3">
            <div><Label>Montant (FCFA)</Label><Input type="number" min={100} step={100} value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div><Label>Motif (optionnel)</Label><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : cotisation mensuelle" /></div>
            <Button disabled={saving} onClick={contribute}>{saving ? "…" : "Cotiser"}</Button>
          </div>
        </Card>

        {isOfficer ? (
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
              <HandCoins className="h-5 w-5 text-primary" />Verser à un membre (retrait)
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Réservé aux dirigeants. Débite la trésorerie et crédite le portefeuille du membre.
            </p>
            <div className="space-y-3">
              <div>
                <Label>Bénéficiaire</Label>
                <Select value={wTarget} onValueChange={setWTarget}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un membre" /></SelectTrigger>
                  <SelectContent>
                    {members.map((m: any) => {
                      const p = profilesMap.get(m.user_id);
                      const label = p?.full_name || p?.email || `Membre ${m.user_id.slice(0, 8)}`;
                      return <SelectItem key={m.user_id} value={m.user_id}>{label}</SelectItem>;
                    })}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Montant (FCFA)</Label><Input type="number" min={100} step={100} value={wAmount} onChange={(e) => setWAmount(e.target.value)} /></div>
              <div><Label>Motif</Label><Input value={wNote} onChange={(e) => setWNote(e.target.value)} placeholder="Ex : remboursement, prime…" /></div>
              <Button disabled={withdrawing} onClick={withdraw} variant="secondary">{withdrawing ? "…" : "Verser"}</Button>
            </div>
          </Card>
        ) : (
          <Card className="p-5">
            <h2 className="mb-3 font-display text-lg font-bold">Cotisations récentes</h2>
            {contribs.length === 0 ? <p className="text-sm text-muted-foreground">Aucune cotisation encore.</p> : (
              <ul className="divide-y divide-border">
                {contribs.slice(0, 20).map((c: any) => (
                  <li key={c.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <p className="font-medium">Membre {c.member_id.slice(0, 8)}</p>
                      <p className="text-xs text-muted-foreground">{dateShort(c.created_at)} · {c.note ?? "—"}</p>
                    </div>
                    <span className="font-bold text-primary">{fcfa(Number(c.amount_fcfa))}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      {isOfficer && (
        <Card className="p-5">
          <h2 className="mb-3 font-display text-lg font-bold">Cotisations récentes</h2>
          {contribs.length === 0 ? <p className="text-sm text-muted-foreground">Aucune cotisation encore.</p> : (
            <ul className="divide-y divide-border">
              {contribs.slice(0, 20).map((c: any) => {
                const p = profilesMap.get(c.member_id);
                const label = p?.full_name || p?.email || `Membre ${c.member_id.slice(0, 8)}`;
                return (
                  <li key={c.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <p className="font-medium">{label}</p>
                      <p className="text-xs text-muted-foreground">{dateShort(c.created_at)} · {c.note ?? "—"}</p>
                    </div>
                    <span className="font-bold text-primary">{fcfa(Number(c.amount_fcfa))}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function CoopDistribTab({ coopId, distribs, balance, isOfficer, onDone }: { coopId: string; distribs: any[]; balance: number; isOfficer: boolean; onDone: () => void }) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"equal" | "weighted">("equal");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const distribute = async () => {
    const n = Number(amount);
    if (!n || n <= 0) return toast.error("Montant invalide");
    if (n > balance) return toast.error("Trésorerie insuffisante");
    if (!confirm(`Distribuer ${fcfa(n)} à tous les membres actifs ?`)) return;
    setSaving(true);
    const { error } = await supabase.rpc("coop_distribute" as any, { _coop: coopId, _total: n, _method: method, _note: note || null });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Distribution effectuée");
    setAmount(""); setNote("");
    onDone();
  };

  return (
    <div className="space-y-6">
      {isOfficer && (
        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
            <HandCoins className="h-5 w-5 text-primary" />Nouvelle distribution
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Trésorerie disponible : <span className="font-bold text-primary">{fcfa(balance)}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><Label>Montant total (FCFA)</Label><Input type="number" min={100} step={100} value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div>
              <Label>Répartition</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="equal">Parts égales</SelectItem>
                  <SelectItem value="weighted">Au prorata des cotisations</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Motif</Label><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : dividende Q1" /></div>
          </div>
          <Button className="mt-3" disabled={saving} onClick={distribute}>{saving ? "…" : "Distribuer"}</Button>
        </Card>
      )}
      <Card className="p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Historique</h2>
        {distribs.length === 0 ? <p className="text-sm text-muted-foreground">Aucune distribution.</p> : (
          <ul className="divide-y divide-border">
            {distribs.map((d: any) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="font-medium">{d.note ?? "Distribution"} <Badge variant="secondary" className="ml-1">{d.method === "weighted" ? "Prorata" : "Égal"}</Badge></p>
                  <p className="text-xs text-muted-foreground">{dateShort(d.created_at)}</p>
                </div>
                <span className="font-bold text-primary">{fcfa(Number(d.total_amount_fcfa))}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function CoopCommissionCard({ initial, onSave }: { initial: number; onSave: (v: number) => Promise<void> }) {
  const [val, setVal] = useState(String(initial));
  const [saving, setSaving] = useState(false);
  return (
    <Card className="p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
        <Percent className="h-5 w-5 text-primary" />Commission de la coopérative
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Perçue sur chaque commande d'un produit de la coopérative, en plus de la commission plateforme.
      </p>
      <div className="flex items-end gap-3">
        <div className="flex-1 max-w-[160px]">
          <Label>Pourcentage (%)</Label>
          <Input type="number" step="0.5" min="0" max="30" value={val} onChange={(e) => setVal(e.target.value)} />
        </div>
        <Button disabled={saving} onClick={async () => {
          setSaving(true);
          try { await onSave(Number(val)); } catch (e: any) { toast.error(e.message); }
          finally { setSaving(false); }
        }}>{saving ? "…" : "Enregistrer"}</Button>
      </div>
    </Card>
  );
}

function CoopTontinesTab({ coopId, isOfficer, members, profilesMap }: { coopId: string; isOfficer: boolean; members: any[]; profilesMap: Map<string, any> }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", cycle_amount_fcfa: 10000, frequency: "monthly" });

  const { data: tontines = [] } = useQuery({
    queryKey: ["coop-tontines", coopId],
    queryFn: async () => (await supabase.from("coop_tontines" as any).select("*")
      .eq("cooperative_id", coopId).order("created_at", { ascending: false })).data ?? [],
  });

  const create = async () => {
    if (!form.name.trim()) return toast.error("Nom requis");
    setCreating(true);
    const { data, error } = await supabase.from("coop_tontines" as any)
      .insert({ cooperative_id: coopId, name: form.name.trim(), cycle_amount_fcfa: form.cycle_amount_fcfa, frequency: form.frequency, created_by: user?.id })
      .select("id").single();
    setCreating(false);
    if (error) return toast.error(error.message);
    // Auto-inscription de tous les membres actifs dans l'ordre courant
    const rows = members.map((m: any, i: number) => ({ tontine_id: (data as any).id, user_id: m.user_id, turn_order: i + 1 }));
    if (rows.length) await supabase.from("coop_tontine_members" as any).insert(rows);
    toast.success("Tontine créée avec " + rows.length + " membre(s)");
    setForm({ name: "", cycle_amount_fcfa: 10000, frequency: "monthly" });
    qc.invalidateQueries({ queryKey: ["coop-tontines", coopId] });
  };

  return (
    <div className="space-y-6">
      {isOfficer && (
        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold"><Repeat className="h-5 w-5 text-primary" />Nouvelle tontine</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2"><Label>Nom</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex : Tontine mensuelle 2026" /></div>
            <div><Label>Montant par tour (FCFA)</Label><Input type="number" min={500} value={form.cycle_amount_fcfa} onChange={(e) => setForm({ ...form, cycle_amount_fcfa: +e.target.value })} /></div>
            <div>
              <Label>Fréquence</Label>
              <Select value={form.frequency} onValueChange={(v) => setForm({ ...form, frequency: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Hebdomadaire</SelectItem>
                  <SelectItem value="monthly">Mensuelle</SelectItem>
                  <SelectItem value="quarterly">Trimestrielle</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button className="mt-3" disabled={creating} onClick={create}>{creating ? "…" : "Créer la tontine"}</Button>
          <p className="mt-2 text-xs text-muted-foreground">Tous les membres actifs sont inscrits automatiquement dans l'ordre d'ancienneté.</p>
        </Card>
      )}

      {tontines.length === 0 ? (
        <Card className="p-5 text-sm text-muted-foreground">Aucune tontine active.</Card>
      ) : (
        tontines.map((t: any) => <TontineCard key={t.id} tontine={t} isOfficer={isOfficer} profilesMap={profilesMap} onChange={() => {
          qc.invalidateQueries({ queryKey: ["coop-tontines", coopId] });
          qc.invalidateQueries({ queryKey: ["coop-wallet", coopId] });
        }} />)
      )}
    </div>
  );
}

function TontineCard({ tontine, isOfficer, profilesMap, onChange }: { tontine: any; isOfficer: boolean; profilesMap: Map<string, any>; onChange: () => void }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const { data: tmembers = [] } = useQuery({
    queryKey: ["tontine-members", tontine.id],
    queryFn: async () => (await supabase.from("coop_tontine_members" as any).select("*")
      .eq("tontine_id", tontine.id).order("turn_order", { ascending: true })).data ?? [],
  });

  const iAmMember = user ? tmembers.some((m: any) => m.user_id === user.id) : false;
  const currentBeneficiary = tmembers.find((m: any) => m.turn_order === tontine.current_turn);

  const contribute = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("tontine_contribute" as any, { _tontine: tontine.id, _amount: tontine.cycle_amount_fcfa });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Cotisation versée");
    onChange();
  };

  const payout = async () => {
    if (!confirm(`Verser la cagnotte au bénéficiaire du tour ${tontine.current_turn} ?`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("tontine_payout" as any, { _tontine: tontine.id });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Bénéficiaire crédité");
    onChange();
  };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold flex items-center gap-2">{tontine.name} <Badge variant={tontine.status === "active" ? "default" : "secondary"}>{tontine.status}</Badge></h3>
          <p className="text-sm text-muted-foreground">
            {fcfa(Number(tontine.cycle_amount_fcfa))} / {tontine.frequency} · Tour {tontine.current_turn} / {tmembers.length}
          </p>
        </div>
        <div className="flex gap-2">
          {iAmMember && tontine.status === "active" && <Button size="sm" onClick={contribute} disabled={busy}>Cotiser {fcfa(Number(tontine.cycle_amount_fcfa))}</Button>}
          {isOfficer && tontine.status === "active" && currentBeneficiary && <Button size="sm" variant="outline" onClick={payout} disabled={busy}>Verser au bénéficiaire</Button>}
        </div>
      </div>
      <ol className="mt-4 divide-y divide-border">
        {tmembers.map((m: any) => {
          const p = profilesMap.get(m.user_id);
          const label = p?.full_name || p?.email || `Membre ${m.user_id.slice(0, 8)}`;
          const isCurrent = m.turn_order === tontine.current_turn;
          const done = m.turn_order < tontine.current_turn;
          return (
            <li key={m.id} className={`flex items-center justify-between py-2 text-sm ${isCurrent ? "font-bold text-primary" : ""}`}>
              <span>{m.turn_order}. {label} {isCurrent && "← tour actuel"} {done && "✓"}</span>
              <span className="text-xs text-muted-foreground">{m.paid_amount_fcfa ? fcfa(Number(m.paid_amount_fcfa)) + " cotisé" : "—"}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function CoopListingsTab({ coopId, isOfficer }: { coopId: string; isOfficer: boolean }) {
  const qc = useQueryClient();
  const { data: listings = [] } = useQuery({
    queryKey: ["coop-all-listings", coopId],
    queryFn: async () => (await supabase.from("listings").select("*")
      .eq("cooperative_id", coopId).order("created_at", { ascending: false })).data ?? [],
  });

  const toggle = async (id: string, is_active: boolean) => {
    const { error } = await supabase.from("listings").update({ is_active: !is_active }).eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["coop-all-listings", coopId] });
    qc.invalidateQueries({ queryKey: ["coop-listings", coopId] });
  };

  const remove = async (id: string) => {
    if (!confirm("Supprimer cette annonce ?")) return;
    const { error } = await supabase.from("listings").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["coop-all-listings", coopId] });
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold flex items-center gap-2"><Package className="h-5 w-5 text-primary" />Annonces de la coopérative</h2>
        <Button asChild size="sm"><Link to="/dashboard"><Plus className="mr-1 h-4 w-4" />Nouvelle annonce</Link></Button>
      </div>
      {listings.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune annonce publiée par la coopérative.</p>
      ) : (
        <ul className="divide-y divide-border">
          {listings.map((l: any) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <Link to="/listings/$id" params={{ id: l.id }} className="font-medium hover:text-primary">{l.title}</Link>
                <p className="text-xs text-muted-foreground">{fcfa(l.price_cfa)}/{l.unit} · Stock {l.stock} · {l.is_active ? "Actif" : "Inactif"}</p>
              </div>
              {isOfficer && (
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => toggle(l.id, l.is_active)}>{l.is_active ? "Désactiver" : "Activer"}</Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(l.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

