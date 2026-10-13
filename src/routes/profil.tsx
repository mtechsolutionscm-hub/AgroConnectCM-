import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Clock } from "lucide-react";
import { toast } from "sonner";
import { getRoleMeta, SELF_ASSIGNABLE_ROLES } from "./profil.roles";
import { OrdersLiveWidget } from "@/components/orders-live-widget";


export const Route = createFileRoute("/profil")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Mon profil — AgroConnect" }] }),
  component: Profil,
});

function Profil() {
  const { user, roles, loading, refresh } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState({ full_name: "", phone: "", country: "", region: "" });

  useEffect(() => { if (!loading && !user) nav({ to: "/auth" }); }, [loading, user, nav]);

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle();
      return data;
    },
  });

  useEffect(() => {
    if (profile) setForm({
      full_name: profile.full_name ?? "", phone: profile.phone ?? "",
      country: profile.country ?? "", region: profile.region ?? "",
    });
  }, [profile]);

  const save = async () => {
    if (!user) return;
    const { error } = await supabase.from("profiles").upsert({ id: user.id, ...form });
    if (error) return toast.error(error.message);
    toast.success("Profil mis à jour");
  };

  // Demandes de rôle en attente pour cet utilisateur
  const { data: myRoleReqs = [] } = useQuery({
    queryKey: ["role-requests-mine", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("role_requests")
        .select("id, role, status, created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return (data ?? []) as Array<{ id: string; role: string; status: string; created_at: string }>;
    },
  });
  const pendingRoles = new Set(
    myRoleReqs.filter((r) => r.status === "pending").map((r) => r.role),
  );

  const requestRole = async (role: (typeof SELF_ASSIGNABLE_ROLES)[number]) => {
    if (!user) return;
    const { error } = await supabase.from("role_requests")
      .insert({ user_id: user.id, role });
    if (error) return toast.error(error.message);
    toast.success("Demande envoyée à l'administrateur");
    qc.invalidateQueries({ queryKey: ["role-requests-mine"] });
    refresh();
  };

  if (!user) return null;

  return (
    <div className="container-app py-10">
      <h1 className="mb-6 font-display text-3xl font-bold">Mon profil</h1>

      {(roles.includes("admin") || roles.includes("transporter")) && (
        <div className="mb-6">
          <OrdersLiveWidget />
        </div>
      )}


      <Tabs defaultValue="info">
        <TabsList>
          <TabsTrigger value="info">Informations</TabsTrigger>
          <TabsTrigger value="roles">Rôles</TabsTrigger>
        </TabsList>

        <TabsContent value="info" className="mt-6">
          <Card className="max-w-2xl p-6">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-primary text-primary-foreground text-2xl font-bold">
                {(profile?.full_name ?? user.email ?? "?").slice(0, 1).toUpperCase()}
              </div>
              <div>
                <p className="font-display text-lg font-bold">{profile?.full_name ?? "Sans nom"}</p>
                <p className="text-sm text-muted-foreground">{user.email}</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Nom complet</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
              <div><Label>Téléphone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div><Label>Pays</Label><Input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></div>
              <div><Label>Région</Label><Input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></div>
            </div>
            <Button className="mt-4" onClick={save}>Enregistrer</Button>
          </Card>
        </TabsContent>

        <TabsContent value="roles" className="mt-6">
          <Card className="max-w-2xl p-6">
            <h2 className="mb-3 font-display text-lg font-bold">Vos rôles actuels</h2>
            <div className="flex flex-wrap gap-2">
              {roles.length === 0 ? <p className="text-sm text-muted-foreground">Aucun rôle</p> :
                roles.map((r) => {
                  const m = getRoleMeta(r); const Icon = m.icon;
                  return <Badge key={r} className={m.color}><Icon className="mr-1 h-3 w-3" />{m.label}</Badge>;
                })}
            </div>

            <h3 className="mb-2 mt-6 font-semibold">Devenir…</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {SELF_ASSIGNABLE_ROLES.map((r) => {
                if (roles.includes(r)) return null;
                const m = getRoleMeta(r); const Icon = m.icon;
                const isPending = pendingRoles.has(r);
                return (
                  <Button
                    key={r}
                    variant="outline"
                    disabled={isPending}
                    onClick={() => requestRole(r)}
                    className="justify-start"
                  >
                    {isPending ? <Clock className="mr-2 h-4 w-4" /> : <Icon className="mr-2 h-4 w-4" />}
                    {isPending ? `Demande en cours (${m.label})` : `Devenir ${m.label.toLowerCase()}`}
                  </Button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Toute demande de rôle est validée par un administrateur avant d'être appliquée à votre compte.
            </p>
            <div className="mt-6">
              <Button asChild variant="secondary"><Link to="/dashboard">Aller à mon tableau de bord →</Link></Button>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
