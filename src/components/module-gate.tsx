import { Link, useRouterState } from "@tanstack/react-router";
import { type ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { moduleForPath, isModuleAllowed, type Role } from "@/lib/modules";
import { Button } from "@/components/ui/button";

/**
 * Garde-fou global : n'affiche le contenu d'une route que si le module
 * correspondant du registre autorise l'utilisateur courant. Sinon,
 * propose une action de repli (connexion ou retour à l'accueil).
 */
export function ModuleGate({ children }: { children: ReactNode }) {
  const { user, roles, loading } = useAuth();
  const { location } = useRouterState();

  const mod = moduleForPath(location.pathname);
  // Route hors registre (auth, /profil détails, /orders/$id, etc.) : laisser passer.
  if (!mod) return <>{children}</>;

  // Attendre la restauration de session pour éviter les faux refus.
  if (loading && mod.auth) {
    return (
      <div className="grid min-h-[40vh] place-items-center text-sm text-forest/60">
        Chargement…
      </div>
    );
  }

  const allowed = isModuleAllowed(mod, !!user, roles as Role[]);
  if (allowed) return <>{children}</>;

  // Non authentifié → invite à se connecter en conservant l'URL cible.
  if (!user) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-forest/70" />
        <h1 className="mb-2 font-display text-xl font-black text-forest">
          Connexion requise
        </h1>
        <p className="mb-4 text-sm text-forest/70">
          Ce module ({mod.label}) nécessite un compte.
        </p>
        <Button asChild className="bg-leaf text-forest hover:bg-leaf/90">
          <Link to="/auth">Se connecter</Link>
        </Button>
      </div>
    );
  }

  // Authentifié mais rôle insuffisant.
  return (
    <div className="mx-auto max-w-md p-6 text-center">
      <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-red-600" />
      <h1 className="mb-2 font-display text-xl font-black text-forest">
        Accès restreint
      </h1>
      <p className="mb-4 text-sm text-forest/70">
        Votre profil ne dispose pas des rôles requis pour accéder à «&nbsp;{mod.label}&nbsp;».
      </p>
      <Button asChild variant="outline">
        <Link to="/">Retour à l'accueil</Link>
      </Button>
    </div>
  );
}
