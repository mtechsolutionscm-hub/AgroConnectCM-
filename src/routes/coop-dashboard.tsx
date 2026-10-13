import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import {
  getCoopSession,
  getCoopDashboard,
  coopLogout,
  reviewCoopJoinRequest,
  removeCoopMember,
  updateCoopMemberRole,
} from "@/lib/coop-auth.functions";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fcfa, dateShort } from "@/lib/format";
import { toast } from "sonner";
import {
  Building2, LogOut, Wallet, Users, ShoppingCart,
  Check, X, UserMinus, TrendingUp, TrendingDown,
} from "lucide-react";

export const Route = createFileRoute("/coop-dashboard")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Tableau de bord coopérative — AgroConnect" }],
  }),
  component: CoopDashboardPage,
});

export function CoopDashboardPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const sessionFn = useServerFn(getCoopSession);
  const dashFn = useServerFn(getCoopDashboard);
  const logoutFn = useServerFn(coopLogout);
  const reviewFn = useServerFn(reviewCoopJoinRequest);
  const removeFn = useServerFn(removeCoopMember);
  const roleFn = useServerFn(updateCoopMemberRole);


  const { data: session, isLoading: sessionLoading } = useQuery({
    queryKey: ["coop-session"],
    queryFn: () => sessionFn(),
  });

  useEffect(() => {
    if (!sessionLoading && session && !session.authenticated) {
      nav({ to: "/coop-login" });
    }
  }, [sessionLoading, session, nav]);

  const { data: dash } = useQuery({
    queryKey: ["coop-dashboard"],
    enabled: !!session?.authenticated,
    queryFn: () => dashFn(),
    refetchInterval: 30_000,
  });

  const reviewMut = useMutation({
    mutationFn: (v: { request_id: string; action: "approve" | "reject" }) =>
      reviewFn({ data: v }),
    onSuccess: () => {
      toast.success("Demande traitée");
      qc.invalidateQueries({ queryKey: ["coop-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeMut = useMutation({
    mutationFn: (member_id: string) => removeFn({ data: { member_id } }),
    onSuccess: () => {
      toast.success("Membre retiré");
      qc.invalidateQueries({ queryKey: ["coop-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const roleMut = useMutation({
    mutationFn: (v: { member_id: string; role: "president" | "treasurer" | "secretary" | "member" }) =>
      roleFn({ data: v }),
    onSuccess: () => {
      toast.success("Rôle mis à jour");
      qc.invalidateQueries({ queryKey: ["coop-dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });


  const doLogout = async () => {
    await logoutFn();
    qc.clear();
    nav({ to: "/coop-login" });
  };

  if (sessionLoading || !session) {
    return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;
  }
  if (!session.authenticated) return null;

  const coop = session.cooperative!;
  const totalBalance = (dash?.wallets ?? []).reduce(
    (s: number, w: any) => s + Number(w.balance_fcfa),
    0,
  );

  return (
    <div className="container-app py-6 sm:py-8">
      {/* Header */}
      <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:flex-wrap sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          {coop.logo_url ? (
            <img src={coop.logo_url} alt={coop.name} className="h-11 w-11 shrink-0 rounded-lg object-cover sm:h-12 sm:w-12" />
          ) : (
            <div className="shrink-0 rounded-lg bg-primary/10 p-2 sm:p-3">
              <Building2 className="h-5 w-5 text-primary sm:h-6 sm:w-6" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold sm:text-2xl">{coop.name}</h1>
            <p className="truncate text-xs text-muted-foreground sm:text-sm">
              <Badge variant="outline" className="mr-2">
                {(coop as any).entity_type === "gic" ? "GIC" :
                 (coop as any).entity_type === "association" ? "Association" : "Coopérative"}
              </Badge>
              {[coop.region, coop.country].filter(Boolean).join(" · ")}
              {" · "}Commission {Number(coop.commission_pct)} %
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={doLogout} className="shrink-0">
          <LogOut className="mr-2 h-4 w-4" /><span className="hidden sm:inline">Déconnexion</span>
        </Button>
      </div>

      {/* KPI cards */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="p-4 sm:p-5">
          <p className="text-xs uppercase text-muted-foreground">Solde total</p>
          <p className="mt-1 font-display text-2xl font-bold sm:text-3xl">{fcfa(totalBalance)}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs uppercase text-muted-foreground">Membres</p>
          <p className="mt-1 font-display text-2xl font-bold sm:text-3xl">{(dash?.members ?? []).length}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs uppercase text-muted-foreground">Commandes récentes</p>
          <p className="mt-1 font-display text-2xl font-bold sm:text-3xl">{(dash?.orders ?? []).length}</p>
        </Card>
      </div>

      <Tabs defaultValue="funds">
        <TabsList>
          <TabsTrigger value="funds"><Wallet className="mr-1 h-4 w-4" />Fonds</TabsTrigger>
          <TabsTrigger value="members">
            <Users className="mr-1 h-4 w-4" />Membres
            {(dash?.pending_requests ?? []).length > 0 && (
              <Badge className="ml-2 h-5 bg-amber-500/20 text-amber-800">
                {dash!.pending_requests.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="orders"><ShoppingCart className="mr-1 h-4 w-4" />Commandes</TabsTrigger>
        </TabsList>

        {/* --- Funds --- */}
        <TabsContent value="funds" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            {(dash?.wallets ?? []).map((w: any) => (
              <Card key={w.id} className="p-5">
                <p className="text-xs uppercase text-muted-foreground">{w.label ?? w.kind}</p>
                <p className="mt-2 font-display text-2xl font-bold">
                  {fcfa(Number(w.balance_fcfa))}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{w.kind}</p>
              </Card>
            ))}
            {(dash?.wallets ?? []).length === 0 && (
              <Card className="p-5 text-sm text-muted-foreground md:col-span-3">
                Aucun portefeuille n'est encore provisionné pour cette coopérative.
              </Card>
            )}
          </div>

          <Card className="p-5">
            <h2 className="mb-3 font-display text-lg font-bold">Dernières transactions</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Description</th>
                    <th className="py-2 pr-3">Catégorie</th>
                    <th className="py-2 pr-3">Statut</th>
                    <th className="py-2 pr-3 text-right">Montant</th>
                  </tr>
                </thead>
                <tbody>
                  {(dash?.transactions ?? []).map((t: any) => (
                    <tr key={t.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 text-muted-foreground">{dateShort(t.created_at)}</td>
                      <td className="py-2 pr-3">{t.description}</td>
                      <td className="py-2 pr-3">
                        <Badge variant="outline">{t.category}</Badge>
                      </td>
                      <td className="py-2 pr-3 text-xs">{t.status}</td>
                      <td className={`py-2 pr-3 text-right font-medium ${t.direction === "credit" ? "text-emerald-700" : "text-red-700"}`}>
                        <span className="inline-flex items-center gap-1">
                          {t.direction === "credit"
                            ? <TrendingUp className="h-3 w-3" />
                            : <TrendingDown className="h-3 w-3" />}
                          {fcfa(Number(t.amount_fcfa))}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(dash?.transactions ?? []).length === 0 && (
                    <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">Aucune transaction récente.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* --- Members --- */}
        <TabsContent value="members" className="space-y-4">
          {(dash?.pending_requests ?? []).length > 0 && (
            <Card className="border-amber-400/60 p-5">
              <h2 className="mb-3 font-display text-lg font-bold text-amber-800 dark:text-amber-400">
                Demandes d'adhésion ({dash!.pending_requests.length})
              </h2>
              <ul className="space-y-2">
                {dash!.pending_requests.map((r: any) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                    <div>
                      <p className="font-medium">{r.profiles?.full_name ?? "—"}</p>
                      <p className="text-xs text-muted-foreground">{r.profiles?.email}</p>
                      {r.message && <p className="mt-1 text-xs italic">« {r.message} »</p>}
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline"
                        onClick={() => reviewMut.mutate({ request_id: r.id, action: "reject" })}
                        disabled={reviewMut.isPending}>
                        <X className="mr-1 h-3 w-3" />Refuser
                      </Button>
                      <Button size="sm"
                        onClick={() => reviewMut.mutate({ request_id: r.id, action: "approve" })}
                        disabled={reviewMut.isPending}>
                        <Check className="mr-1 h-3 w-3" />Approuver
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="p-5">
            <h2 className="mb-3 font-display text-lg font-bold">Membres actifs</h2>
            <ul className="divide-y">
              {(dash?.members ?? []).map((m: any) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.profiles?.full_name ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {m.profiles?.email}{m.profiles?.phone ? ` · ${m.profiles.phone}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">Depuis {dateShort(m.joined_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      className="rounded-md border bg-background px-2 py-1 text-xs"
                      value={m.role ?? "member"}
                      onChange={(e) =>
                        roleMut.mutate({
                          member_id: m.id,
                          role: e.target.value as "president" | "treasurer" | "secretary" | "member",
                        })
                      }
                      disabled={roleMut.isPending}
                    >
                      <option value="member">Membre</option>
                      <option value="secretary">Secrétaire</option>
                      <option value="treasurer">Trésorier</option>
                      <option value="president">Président</option>
                    </select>
                    <Button size="sm" variant="ghost"
                      onClick={() => {
                        if (confirm("Retirer ce membre de la coopérative ?")) removeMut.mutate(m.id);
                      }}
                      disabled={removeMut.isPending}>
                      <UserMinus className="mr-1 h-3 w-3" />Retirer
                    </Button>
                  </div>
                </li>
              ))}

              {(dash?.members ?? []).length === 0 && (
                <li className="py-6 text-center text-sm text-muted-foreground">Aucun membre.</li>
              )}
            </ul>
          </Card>
        </TabsContent>

        {/* --- Orders --- */}
        <TabsContent value="orders">
          <Card className="p-5">
            <h2 className="mb-3 font-display text-lg font-bold">Commandes rattachées</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Réf.</th>
                    <th className="py-2 pr-3">Statut</th>
                    <th className="py-2 pr-3 text-right">Total</th>
                    <th className="py-2 pr-3 text-right">Commission</th>
                  </tr>
                </thead>
                <tbody>
                  {(dash?.orders ?? []).map((o: any) => (
                    <tr key={o.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 text-muted-foreground">{dateShort(o.created_at)}</td>
                      <td className="py-2 pr-3 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                      <td className="py-2 pr-3"><Badge variant="outline">{o.status}</Badge></td>
                      <td className="py-2 pr-3 text-right">{fcfa(Number(o.total_cfa))}</td>
                      <td className="py-2 pr-3 text-right font-medium text-emerald-700">
                        {fcfa(Number(o.order_escrow?.coop_fee_fcfa ?? 0))}
                      </td>
                    </tr>
                  ))}
                  {(dash?.orders ?? []).length === 0 && (
                    <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">Aucune commande.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
