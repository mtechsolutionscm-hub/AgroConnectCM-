import { type ReactNode, useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { canShop, type Role } from "@/components/app-nav";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShieldAlert } from "lucide-react";

type Props = {
  allow: Role[] | "buyers"; // "buyers" = anyone who can shop
  children: ReactNode;
  fallbackPath?: string;
};

/**
 * Client-side role gate. Renders children only if the signed-in user matches.
 * If not signed in, redirects to /auth. If role mismatch, shows a friendly notice.
 */
export function RoleGuard({ allow, children, fallbackPath = "/" }: Props) {
  const { user, roles, loading, rolesLoading } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth" });
  }, [loading, user, nav]);

  if (loading || !user || rolesLoading) {
    return <div className="container-app py-16 text-center text-muted-foreground">Chargement…</div>;
  }

  const ok =
    allow === "buyers"
      ? canShop(roles as Role[])
      : (roles as Role[]).some((r) => allow.includes(r));

  if (!ok) {
    return (
      <div className="container-app py-16">
        <Card className="mx-auto max-w-md p-8 text-center">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
          <h1 className="mb-2 font-display text-xl font-bold">Accès non disponible</h1>
          <p className="mb-4 text-sm text-muted-foreground">
            Cette page n'est pas destinée à votre profil. Retournez à votre espace ou consultez le
            reste de la plateforme.
          </p>
          <Button asChild><Link to={fallbackPath}>Retour</Link></Button>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
