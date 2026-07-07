import { Link, useRouterState } from "@tanstack/react-router";
import { type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  LayoutDashboard, ShieldCheck, Sparkles, Users, Truck, Wallet,
  Settings2, MapPin, FileText, Bell, ExternalLink,
} from "lucide-react";
import { useAuth, type AppRole } from "@/hooks/use-auth";

type QuickLink = {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: AppRole[]; // if omitted, always visible for logged-in users
  adminOnly?: boolean;
};

const QUICK_LINKS: QuickLink[] = [
  { to: "/admin", label: "Console admin", icon: ShieldCheck, adminOnly: true },
  { to: "/admin/focal-points", label: "Points focaux", icon: MapPin, adminOnly: true },
  { to: "/cms", label: "Contenu (CMS)", icon: FileText },
  { to: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
  { to: "/coop-dashboard", label: "Espace coopérative", icon: Users, roles: ["cooperative"] },
  { to: "/deliveries", label: "Espace livreur", icon: Truck, roles: ["transporter"] },
  { to: "/orders", label: "Mes commandes", icon: FileText },
  { to: "/wallet", label: "Portefeuille", icon: Wallet },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/profil", label: "Mon profil & rôles", icon: Settings2 },
];

export function BackofficeShell({
  title,
  subtitle,
  crumbs = [],
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  crumbs?: { label: string; to?: string }[];
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, roles } = useAuth();
  const isAdmin = roles.includes("admin");
  const { location } = useRouterState();

  const links = QUICK_LINKS.filter((l) => {
    if (l.adminOnly) return isAdmin;
    if (l.roles && !l.roles.some((r) => roles.includes(r))) return false;
    return !!user;
  });

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-muted/30">
      {/* Hero */}
      <div className="border-b border-border/60 bg-gradient-to-r from-forest via-forest to-primary/90 text-primary-foreground">
        <div className="container-app py-8">
          {crumbs.length > 0 && (
            <nav aria-label="Fil d'Ariane" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-primary-foreground/70">
              {crumbs.map((c, i) => (
                <span key={i} className="flex items-center gap-1">
                  {c.to ? <Link to={c.to} className="hover:text-primary-foreground hover:underline">{c.label}</Link> : <span>{c.label}</span>}
                  {i < crumbs.length - 1 && <span>›</span>}
                </span>
              ))}
            </nav>
          )}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 font-display text-3xl font-black tracking-tight">
                <Sparkles className="h-7 w-7 text-gold" />
                {title}
              </h1>
              {subtitle && <p className="mt-1 max-w-2xl text-sm text-primary-foreground/80">{subtitle}</p>}
              {roles.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {roles.map((r) => (
                    <Badge key={r} variant="outline" className="border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground uppercase tracking-wider text-[10px]">
                      {r}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
          </div>
        </div>
      </div>

      {/* Main */}
      <div className="container-app grid gap-6 py-6 lg:grid-cols-[240px_1fr]">
        {/* Side nav (desktop) */}
        <aside className="hidden lg:block">
          <Card className="sticky top-20 p-3">
            <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Accès rapide
            </p>
            <ul className="space-y-0.5">
              {links.map((l) => {
                const active = location.pathname === l.to;
                return (
                  <li key={l.to}>
                    <Link
                      to={l.to}
                      className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
                        active ? "bg-primary/10 font-semibold text-primary" : "text-foreground/70 hover:bg-muted"
                      }`}
                    >
                      <l.icon className="h-4 w-4" />
                      <span className="truncate">{l.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </aside>

        <div className="min-w-0 space-y-6">
          {/* Mobile quick chips */}
          <div className="lg:hidden -mx-4 overflow-x-auto px-4">
            <div className="flex gap-2 pb-2">
              {links.map((l) => {
                const active = location.pathname === l.to;
                return (
                  <Link
                    key={l.to}
                    to={l.to}
                    className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                      active ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    <l.icon className="h-3.5 w-3.5" />
                    {l.label}
                  </Link>
                );
              })}
            </div>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export function BackofficeSection({
  title, description, icon: Icon, action, children,
}: {
  title: string;
  description?: string;
  icon?: typeof LayoutDashboard;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            {Icon && <Icon className="h-5 w-5 text-primary" />}
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ emoji = "✨", title, cta }: { emoji?: string; title: string; cta?: { to: string; label: string } }) {
  return (
    <Card className="flex flex-col items-center gap-3 p-8 text-center">
      <span className="text-4xl" aria-hidden>{emoji}</span>
      <p className="text-sm text-muted-foreground">{title}</p>
      {cta && (
        <Button asChild size="sm" variant="outline">
          <Link to={cta.to}>{cta.label} <ExternalLink className="ml-1 h-3 w-3" /></Link>
        </Button>
      )}
    </Card>
  );
}
