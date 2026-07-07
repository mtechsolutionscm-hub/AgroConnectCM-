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
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger,
  SidebarInset, SidebarHeader, useSidebar,
} from "@/components/ui/sidebar";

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
    <SidebarProvider>
      <div className="flex min-h-[calc(100vh-4rem)] w-full bg-muted/30">
        <BackofficeSidebar links={links} activePath={location.pathname} />
        <SidebarInset className="min-w-0 bg-transparent">
          {/* Hero */}
          <div className="border-b border-border/60 bg-gradient-to-r from-forest via-forest to-primary/90 text-primary-foreground">
            <div className="container-app py-5 sm:py-6">
              <div className="mb-2 flex items-center gap-2">
                <SidebarTrigger className="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" />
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
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}

function BackofficeSidebar({
  links, activePath,
}: {
  links: QuickLink[];
  activePath: string;
}) {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  return (
    <Sidebar
      collapsible="icon"
      className="top-14 !h-[calc(100svh-3.5rem)] lg:top-16 lg:!h-[calc(100svh-4rem)]"
    >
      <SidebarHeader className="border-b">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          {!collapsed && (
            <span className="truncate font-display text-sm font-bold">Back-office</span>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Accès rapide</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {links.map((l) => {
                const active = activePath === l.to;
                return (
                  <SidebarMenuItem key={l.to}>
                    <SidebarMenuButton asChild isActive={active} tooltip={l.label}>
                      <Link to={l.to} className="flex items-center gap-2">
                        <l.icon className="h-4 w-4" />
                        <span className="truncate">{l.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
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
