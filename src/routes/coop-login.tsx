import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { coopLogin } from "@/lib/coop-auth.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Building2, LogIn } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/coop-login")({
  head: () => ({
    meta: [
      { title: "Espace coopérative — AgroConnect" },
      { name: "description", content: "Connexion au tableau de bord de gestion de votre coopérative." },
    ],
  }),
  component: CoopLoginPage,
});

function CoopLoginPage() {
  const nav = useNavigate();
  const loginFn = useServerFn(coopLogin);
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await loginFn({ data: { login_id: loginId.trim(), password } });
      toast.success("Bienvenue !");
      nav({ to: "/coop-dashboard" });
    } catch (err: any) {
      toast.error(err?.message ?? "Connexion impossible");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-app flex min-h-[70vh] items-center justify-center py-10">
      <Card className="w-full max-w-md p-6">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 rounded-full bg-primary/10 p-3">
            <Building2 className="h-6 w-6 text-primary" />
          </div>
          <h1 className="font-display text-2xl font-bold">Espace coopérative</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Connectez-vous avec l'identifiant fourni par l'administration.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label htmlFor="login">Identifiant coopérative</Label>
            <Input
              id="login"
              autoComplete="username"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder="coop-xxxxxxxx"
              required
            />
          </div>
          <div>
            <Label htmlFor="password">Mot de passe</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            <LogIn className="mr-2 h-4 w-4" />
            {busy ? "Connexion…" : "Se connecter"}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Pas encore d'accès ? Contactez un administrateur AgroConnect.
        </p>
      </Card>
    </div>
  );
}
