import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Landmark, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const Route = createFileRoute("/institution-login")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Connexion institutionnelle — AgroConnect" },
      { name: "description", content: "Accès sécurisé aux tableaux de bord des institutions partenaires AgroConnect." },
      { property: "og:title", content: "Connexion institutionnelle — AgroConnect" },
      { property: "og:description", content: "Accès sécurisé aux tableaux de bord des institutions partenaires AgroConnect." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InstitutionLoginPage,
});

function InstitutionLoginPage() {
  const navigate = useNavigate();
  const { user, roles, loading, refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user && roles.includes("institution")) {
      const timer = window.setTimeout(() => navigate({ to: "/institution", replace: true }), 250);
      return () => window.clearTimeout(timer);
    }
  }, [loading, navigate, roles, user]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const identifier = email.trim().toLowerCase();

    if (/^coop[-_]/i.test(identifier)) {
      setError("Cet identifiant est un accès coopérative. Utilisez la page de connexion coopérative.");
      navigate({ to: "/coop-login" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
      setError("Entrez l’adresse email complète fournie par l’administrateur (exemple : minader@agroconnectcm.com).");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: identifier, password });
      if (signInError) {
        throw new Error(
          /invalid login credentials/i.test(signInError.message)
            ? "Email ou mot de passe incorrect. Vérifiez les identifiants transmis par l’administrateur."
            : signInError.message,
        );
      }

      const { data: current } = await supabase.auth.getUser();
      if (!current.user) throw new Error("Connexion impossible");

      const { data: membership, error: membershipError } = await supabase
        .from("institution_members")
        .select("institution_id, institutions!inner(is_active)")
        .eq("user_id", current.user.id)
        .eq("institutions.is_active", true)
        .limit(1)
        .maybeSingle();

      if (membershipError || !membership) {
        const { data: adminRow } = await supabase
          .from("user_roles").select("user_id")
          .eq("user_id", current.user.id).eq("role", "admin").maybeSingle();
        if (!adminRow) {
          await supabase.auth.signOut();
          throw new Error(
            "Ce compte n’est rattaché à aucune institution active. Demandez à l’administrateur de créer ou réactiver votre accès.",
          );
        }
      }

      await refresh();
      toast.success("Connexion institutionnelle réussie");
      navigate({ to: "/institution", replace: true });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Identifiants incorrects";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-app grid min-h-[calc(100vh-4rem)] place-items-center py-8 sm:py-12">
      <Card className="w-full max-w-md p-5 shadow-lift sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Landmark className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold">Accès institutionnel</h1>
          <p className="mt-1 text-sm text-muted-foreground">MINADER, MINPROFF, FAO, IRAD et institutions partenaires</p>
        </div>

        {error && (
          <div className="mb-4 flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <form className="space-y-4" onSubmit={submit}>
          <div>
            <Label htmlFor="institution-email">Identifiant (adresse email)</Label>
            <Input id="institution-email" type="text" inputMode="email" autoComplete="username" placeholder="minader@agroconnectcm.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="institution-password">Mot de passe</Label>
            <Input id="institution-password" type="password" autoComplete="current-password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Vérification…" : "Accéder au tableau de bord"}
          </Button>
        </form>

        <div className="mt-5 space-y-2 text-center text-xs text-muted-foreground">
          <p>Les identifiants sont délivrés par l’administrateur AgroConnect.</p>
          <p>
            <Link to="/auth" className="font-semibold text-primary hover:underline">Connexion utilisateur classique</Link>
          </p>
          <p>
            Vous êtes une coopérative ?{" "}
            <Link to="/coop-login" className="font-semibold text-primary hover:underline">Connexion coopérative</Link>
          </p>
        </div>
      </Card>
    </div>
  );
}