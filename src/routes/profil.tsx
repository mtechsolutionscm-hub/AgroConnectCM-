import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { User, Shield, Sprout, Users } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/profil")({
  head: () => ({ meta: [{ title: "Mon profil — AgroConnect" }] }),
  component: Profil,
});

const ROLE_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; color: string }> = {
  customer: { label: "Client", icon: User, color: "bg-blue-500/15 text-blue-700 dark:text-blue-300" },
  farmer: { label: "Producteur", icon: Sprout, color: "bg-green-500/15 text-green-700 dark:text-green-300" },
  cooperative: { label: "Coopérative", icon: Users, color: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  coop: { label: "Coopérative", icon: Users, color: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  transformer: { label: "Transformateur", icon: Sprout, color: "bg-purple-500/15 text-purple-700 dark:text-purple-300" },
  transporter: { label: "Transporteur", icon: User, color: "bg-teal-500/15 text-teal-700 dark:text-teal-300" },
  admin: { label: "Admin", icon: Shield, color: "bg-red-500/15 text-red-700 dark:text-red-300" },
};
const FALLBACK_META = { label: "Rôle", icon: User, color: "bg-muted text-muted-foreground" };

function Profil() {
  const { user, roles, loading, refresh } = useAuth();
  const nav = useNavigate();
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

  const requestRole = async (role: "farmer" | "cooperative") => {
    if (!user) return;
    // Self-assign: producer and cooperative roles can be self-claimed
    const { error } = await supabase.from("user_roles").insert({ user_id: user.id, role });
    if (error) return toast.error(error.message);
    toast.success(`Rôle ${role} ajouté`);
    refresh();
  };

  if (!user) return null;

  return (
    <div className="container-app py-10">
      <h1 className="mb-6 font-display text-3xl font-bold">Mon profil</h1>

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
                  const m = ROLE_META[r] ?? FALLBACK_META; const Icon = m.icon;
                  return <Badge key={r} className={m.color}><Icon className="mr-1 h-3 w-3" />{m.label}</Badge>;
                })}
            </div>

            <h3 className="mb-2 mt-6 font-semibold">Devenir…</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["farmer", "cooperative"] as const).map((r) => {
                if (roles.includes(r)) return null;
                const m = ROLE_META[r]; const Icon = m.icon;
                return (
                  <Button key={r} variant="outline" onClick={() => requestRole(r)} className="justify-start">
                    <Icon className="mr-2 h-4 w-4" /> Devenir {m.label.toLowerCase()}
                  </Button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Le rôle admin doit être accordé par un administrateur existant.</p>
            <div className="mt-6">
              <Button asChild variant="secondary"><Link to="/dashboard">Aller à mon tableau de bord →</Link></Button>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
