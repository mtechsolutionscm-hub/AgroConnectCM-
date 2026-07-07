import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  LayoutDashboard, ShieldCheck, Sparkles, Users, Truck, Wallet,
  Settings2, MapPin, FileText, Bell, ExternalLink, PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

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
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const links = QUICK_LINKS.filter((l) => {
    if (l.adminOnly) return isAdmin;
    if (l.roles && !l.roles.some((r) => roles.includes(r))) return false;
    return !!user;
  });

  const activePath = location.pathname;

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] w-full bg-muted/30 lg:min-h-[calc(100vh-4rem)]">
      {/* Desktop sidebar — sticky inside the app-shell main column, no fixed positioning */}
      <aside
        className={cn(
          "sticky top-14 hidden shrink-0 self-start border-r border-border/60 bg-sidebar transition-[width] duration-200 md:block lg:top-16",
          collapsed ? "w-14" : "w-60",
        )}
        style={{ height: "calc(100vh - 3.5rem)" }}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b px-3 py-2.5">
            {!collapsed && (
              <span className="flex items-center gap-2 truncate font-display text-sm font-bold">
                <Sparkles className="h-4 w-4 text-primary" />Back-office
              </span>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={collapsed ? "Ouvrir la barre latérale" : "Réduire la barre latérale"}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>
          <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
            <p className={cn("px-2 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground", collapsed && "sr-only")}>
              Accès rapide
            </p>
            {links.map((l) => {
              const active = activePath === l.to;
              return (
                <Link
                  key={l.to}
                  to={l.to}
                  title={collapsed ? l.label : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition-colors",
                    active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    collapsed && "justify-center",
                  )}
                >
                  <l.icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{l.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setMobileOpen(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <aside
            className="absolute inset-y-0 left-0 w-64 border-r bg-sidebar shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b px-3 py-2.5">
              <span className="flex items-center gap-2 font-display text-sm font-bold">
                <Sparkles className="h-4 w-4 text-primary" />Back-office
              </span>
              <button onClick={() => setMobileOpen(false)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-muted" aria-label="Fermer">
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-0.5 p-2">
              {links.map((l) => {
                const active = activePath === l.to;
                return (
                  <Link
                    key={l.to}
                    to={l.to}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium",
                      active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <l.icon className="h-4 w-4" />
                    <span>{l.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Hero */}
        <div className="border-b border-border/60 bg-gradient-to-r from-forest via-forest to-primary/90 text-primary-foreground">
          <div className="container-app py-5 sm:py-6">
            <div className="mb-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="grid h-8 w-8 place-items-center rounded-md text-primary-foreground hover:bg-primary-foreground/10 md:hidden"
                aria-label="Ouvrir le menu"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
              {crumbs.length > 0 && (
                <nav aria-label="Fil d'Ariane" className="flex flex-wrap items-center gap-1 text-[11px] text-primary-foreground/70">
                  {crumbs.map((c, i) => (
                    <span key={i} className="flex items-center gap-1">
                      {c.to ? <Link to={c.to} className="hover:text-primary-foreground hover:underline">{c.label}</Link> : <span>{c.label}</span>}
                      {i < crumbs.length - 1 && <span>›</span>}
                    </span>
                  ))}
                </nav>
              )}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 font-display text-xl font-black tracking-tight sm:text-2xl">
                  <Sparkles className="h-5 w-5 shrink-0 text-gold" />
                  <span className="truncate">{title}</span>
                </h1>
                {subtitle && <p className="mt-1 line-clamp-1 max-w-2xl text-xs text-primary-foreground/75 sm:text-sm">{subtitle}</p>}
              </div>
              {actions && <div className="flex shrink-0 flex-wrap justify-end gap-2">{actions}</div>}
            </div>
          </div>
        </div>

        {/* Main */}
        <div className="container-app py-6">
          <div className="min-w-0 space-y-6">{children}</div>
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
