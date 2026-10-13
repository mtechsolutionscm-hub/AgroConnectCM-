import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Nouveau mot de passe — AgroConnect" },
    { name: "description", content: "Choisissez un nouveau mot de passe pour votre compte AgroConnect." },
    { property: "og:title", content: "Nouveau mot de passe — AgroConnect" },
    { property: "og:description", content: "Réinitialisez votre mot de passe AgroConnect." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPassword,
});

function ResetPassword() {
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((evt, s) => {
      if (evt === "PASSWORD_RECOVERY" || s) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 6) return toast.error("6 caractères minimum");
    if (pw !== pw2) return toast.error("Les mots de passe ne correspondent pas");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Mot de passe mis à jour");
    nav({ to: "/" });
  };

  return (
    <div className="container-app grid min-h-[70vh] place-items-center py-10">
      <Card className="w-full max-w-md p-8">
        <h1 className="mb-4 font-display text-2xl font-bold">Nouveau mot de passe</h1>
        {!ready ? (
          <p className="text-sm text-muted-foreground">Ouvrez cette page depuis le lien reçu par email. Si le lien a expiré, redemandez-en un depuis la page de connexion.</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div><Label htmlFor="pw">Nouveau mot de passe</Label><Input id="pw" type="password" minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} required /></div>
            <div><Label htmlFor="pw2">Confirmer</Label><Input id="pw2" type="password" minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} required /></div>
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "…" : "Enregistrer"}</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
