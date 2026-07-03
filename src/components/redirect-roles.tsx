import { type ReactNode, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import type { Role } from "@/components/app-nav";

type Props = {
  /** Roles that should be redirected away from this route. */
  roles: Role[];
  /** Destination for redirected roles. */
  to: string;
  children: ReactNode;
};

/**
 * If the signed-in user holds any of the given roles, redirect them elsewhere.
 * Otherwise render children. Used to keep admins out of buyer/consumer pages
 * so their surface stays focused on platform management.
 */
export function RedirectRoles({ roles, to, children }: Props) {
  const { roles: userRoles, loading } = useAuth();
  const nav = useNavigate();
  const shouldRedirect = !loading && (userRoles as Role[]).some((r) => roles.includes(r));

  useEffect(() => {
    if (shouldRedirect) nav({ to, replace: true });
  }, [shouldRedirect, to, nav]);

  if (shouldRedirect) {
    return <div className="container-app py-16 text-center text-muted-foreground">Redirection…</div>;
  }
  return <>{children}</>;
}
