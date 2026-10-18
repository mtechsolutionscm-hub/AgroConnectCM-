import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { AlertCircle, Landmark, Leaf } from "lucide-react";

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Connexion — AgroConnect" },
    { name: "description", content: "Connectez-vous à AgroConnect pour vendre, acheter et gérer vos activités agricoles." },
    { property: "og:title", content: "Connexion — AgroConnect" },
    { property: "og:description", content: "Accédez à votre espace AgroConnect." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AuthPage,
});

function AuthPage() {
  const nav = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const nextPath = (() => {
    if (typeof window === "undefined") return "/";
    const q = new URL(window.location.href).searchParams.get("next");
    return q && q.startsWith("/") ? q : "/";
  })();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (data.session) nav({ to: nextPath }); });
  }, [nav, nextPath]);

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    setNeedsConfirmation(false);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email, password: pw,
          options: { data: { full_name: name }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setNeedsConfirmation(true);
          toast.success("Compte créé — vérifiez votre email pour l'activer.");
          return;
        }
        toast.success("Compte créé — vous êtes connecté.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
        if (error) throw error;
        const { error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        toast.success("Bienvenue !");
      }
      nav({ to: nextPath });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Erreur d'authentification";
      const isUnconfirmed = /email not confirmed/i.test(message);
      setNeedsConfirmation(isUnconfirmed);
      setAuthError(isUnconfirmed ? "Votre email n'est pas encore confirmé." : message);
      toast.error(isUnconfirmed ? "Email non confirmé" : message);
    } finally { setBusy(false); }
  };

  const resendConfirmation = async () => {
    if (!email) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      toast.success("Email de confirmation renvoyé.");
      setAuthError("Vérifiez votre boîte mail, puis revenez vous connecter.");
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Impossible de renvoyer l'email";
      setAuthError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const redirect = `${window.location.origin}${nextPath !== "/" ? `/auth?next=${encodeURIComponent(nextPath)}` : ""}`;
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: redirect || window.location.origin });
    if (r.error) toast.error("Échec Google: " + (r.error.message ?? "inconnu"));
    else if (!r.redirected) nav({ to: nextPath });
  };

  return (
    <div className="container-app grid min-h-[calc(100vh-4rem)] place-items-center py-10">
      <Card className="w-full max-w-md p-8 shadow-lift">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
            <Leaf className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold">{mode === "signin" ? "Bon retour" : "Créer un compte"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "signin" ? "Connectez-vous pour continuer" : "Rejoignez la communauté AgroConnect"}
          </p>
        </div>

        {authError && (
          <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            <div className="flex gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-2">
                <p className="font-semibold">{authError}</p>
                {needsConfirmation && (
                  <p className="text-xs text-destructive/80">Confirmez votre adresse email ou renvoyez le lien de confirmation.</p>
                )}
              </div>
            </div>
          </div>
        )}

        <Button type="button" variant="outline" className="w-full" onClick={google} disabled={busy}>
          Continuer avec Google
        </Button>
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
          Si la page Google affiche « connexion non sécurisée » ou ne s'ouvre pas, votre réseau mobile bloque ce service :
          passez en Wi‑Fi, désactivez VPN/bloqueur, ou utilisez simplement votre email ci‑dessous.
        </p>
        <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" /> ou <div className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={handle} className="space-y-3">
          {mode === "signup" && (
            <div><Label htmlFor="name">Nom complet</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required /></div>
          )}
          <div><Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div><Label htmlFor="pw">Mot de passe</Label>
            <Input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} required /></div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "..." : mode === "signin" ? "Se connecter" : "Créer mon compte"}
          </Button>
          {mode === "signin" && (
            <button type="button" className="block w-full text-right text-xs font-semibold text-primary hover:underline" disabled={busy}
              onClick={async () => {
                if (!email) { setAuthError("Saisissez votre email ci-dessus, puis cliquez sur « Mot de passe oublié ? »."); return; }
                setBusy(true);
                const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
                setBusy(false);
                if (error) { setAuthError(error.message); toast.error(error.message); return; }
                setAuthError(null);
                toast.success("Email de réinitialisation envoyé. Vérifiez votre boîte mail.");
              }}>Mot de passe oublié ?</button>
          )}
          {needsConfirmation && (
            <Button type="button" variant="outline" className="w-full" disabled={busy || !email} onClick={resendConfirmation}>
              Renvoyer l'email de confirmation
            </Button>
          )}
        </form>

        <p className="mt-5 text-center text-sm text-muted-foreground">
          {mode === "signin" ? "Nouveau ici ?" : "Déjà inscrit ?"}{" "}
          <button className="font-semibold text-primary hover:underline" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
            {mode === "signin" ? "Créer un compte" : "Se connecter"}
          </button>
        </p>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link to="/">Continuer sans se connecter</Link>
        </p>
      </Card>
    </div>
  );
}
