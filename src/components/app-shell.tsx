import { Link, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Leaf, ShoppingBasket, LayoutDashboard, Users, Bell, LogOut, Sparkles,
  TrendingUp, GraduationCap, Briefcase, CloudRain, Wallet, User as UserIcon,
  Menu, X, MoreHorizontal, Truck, Factory, Sprout, ShieldCheck, Pencil,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import logoAsset from "@/assets/agroconnect-logo.png.asset.json";

type Role = "admin" | "customer" | "farmer" | "transformer" | "transporter" | "coop";
type NavItem = { to: string; label: string; icon: typeof Leaf; auth?: boolean; roles?: Role[] };

const NAV: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket },
  { to: "/prix", label: "Prix marché", icon: TrendingUp },
  { to: "/agribot", label: "AgriBot", icon: Sparkles, auth: true, roles: ["admin", "farmer", "transformer", "coop"] },
  { to: "/alerts", label: "Climat", icon: CloudRain, roles: ["admin", "farmer", "transformer", "transporter", "coop"] },
  { to: "/trainings", label: "Formations", icon: GraduationCap },
  { to: "/jobs", label: "Emplois", icon: Briefcase },
  { to: "/cooperatives", label: "Coopératives", icon: Users },
  { to: "/credit", label: "Crédit", icon: Wallet, auth: true, roles: ["admin", "farmer", "coop", "transformer"] },
  { to: "/dashboard", label: "Espace", icon: LayoutDashboard, auth: true },
  { to: "/cms", label: "CMS contenu", icon: Pencil, auth: true },
];

// Role-specific quick actions surfaced first in the mobile bottom bar.
const ROLE_PRIMARY: Record<Role, NavItem[]> = {
  admin: [
    { to: "/dashboard", label: "Admin", icon: ShieldCheck },
    { to: "/admin/focal-points", label: "Focaux", icon: Users },
    { to: "/prix", label: "Prix", icon: TrendingUp },
  ],
  farmer: [
    { to: "/dashboard", label: "Ferme", icon: Sprout },
    { to: "/prix", label: "Prix", icon: TrendingUp },
    { to: "/agribot", label: "AgriBot", icon: Sparkles },
  ],
  transformer: [
    { to: "/dashboard", label: "Atelier", icon: Factory },
    { to: "/", label: "Marché", icon: ShoppingBasket },
    { to: "/agribot", label: "AgriBot", icon: Sparkles },
  ],
  transporter: [
    { to: "/dashboard", label: "Courses", icon: Truck },
    { to: "/", label: "Marché", icon: ShoppingBasket },
    { to: "/alerts", label: "Climat", icon: CloudRain },
  ],
  coop: [
    { to: "/dashboard", label: "Coop", icon: Users },
    { to: "/cooperatives", label: "Réseau", icon: Users },
    { to: "/prix", label: "Prix", icon: TrendingUp },
  ],
  customer: [
    { to: "/", label: "Marché", icon: ShoppingBasket },
    { to: "/cart", label: "Panier", icon: ShoppingBasket },
    { to: "/dashboard", label: "Espace", icon: LayoutDashboard },
  ],
};

const GUEST_BOTTOM: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket },
  { to: "/prix", label: "Prix", icon: TrendingUp },
  { to: "/cooperatives", label: "Coops", icon: Users },
];

function isActive(pathname: string, to: string) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(to + "/");
}

function dedupe(items: NavItem[]) {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.to) ? false : (seen.add(i.to), true)));
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { location } = useRouterState();
  const [cartCount, setCartCount] = useState(0);
  const [notifCount, setNotifCount] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [roles, setRoles] = useState<Role[]>([]);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const plusBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerTitleId = useId();
  const drawerId = useId();

  useEffect(() => {
    if (!user) { setCartCount(0); setNotifCount(0); setRoles([]); return; }
    supabase.from("cart_items").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).then(({ count }) => setCartCount(count ?? 0));
    supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).eq("read", false).then(({ count }) => setNotifCount(count ?? 0));
    supabase.from("user_roles").select("role").eq("user_id", user.id)
      .then(({ data }) => setRoles(((data ?? []).map((r: { role: string }) => r.role as Role))));
  }, [user, location.pathname]);

  useEffect(() => { setMobileMenu(false); }, [location.pathname]);

  // Focus management + Esc + focus trap for mobile drawer
  useEffect(() => {
    if (!mobileMenu) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const root = drawerRef.current;
    const focusables = () =>
      root
        ? Array.from(
            root.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((el) => !el.hasAttribute("aria-hidden"))
        : [];
    // Move focus into the drawer
    const first = focusables()[0];
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileMenu(false);
        return;
      }
      if (e.key === "Tab") {
        const items = focusables();
        if (items.length === 0) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey && active === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && active === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      // Return focus to the trigger
      (previouslyFocused ?? plusBtnRef.current)?.focus?.();
    };
  }, [mobileMenu]);

  const closeMenu = useCallback(() => setMobileMenu(false), []);

  const visibleNav = NAV.filter((n) => {
    if (n.auth && !user) return false;
    if (!n.roles) return true;
    if (!user) return false;
    return roles.some((r) => n.roles!.includes(r));
  });

  const bottomItems = useMemo<NavItem[]>(() => {
    if (!user) return GUEST_BOTTOM;
    const primary = roles.flatMap((r) => ROLE_PRIMARY[r] ?? []);
    const base = primary.length ? primary : [
      { to: "/", label: "Marché", icon: ShoppingBasket },
      { to: "/dashboard", label: "Espace", icon: LayoutDashboard },
      { to: "/agribot", label: "AgriBot", icon: Sparkles },
    ];
    return dedupe(base).slice(0, 3);
  }, [user, roles]);

  return (
    <div className="flex min-h-screen bg-cream">
      {/* Desktop / tablet sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border/60 bg-forest text-cream lg:flex">
        <div className="border-b border-white/10 px-6 py-5">
          <Link to="/" className="flex items-center gap-3 font-display text-xl font-black">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-white shadow-sm">
              <img src={logoAsset.url} alt="AgroConnect" className="h-9 w-9 object-contain" />
            </span>
            AgroConnect
          </Link>
          <p className="mt-1 text-xs text-cream/60">Résilience agricole</p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleNav.map((n) => {
            const active = isActive(location.pathname, n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? "bg-leaf text-forest" : "text-cream/80 hover:bg-white/5 hover:text-cream"
                }`}
              >
                <n.icon className="h-4 w-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          {user ? (
            <div className="space-y-1">
              <Link to="/profil" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-cream/80 hover:bg-white/5">
                <UserIcon className="h-4 w-4" /> Mon profil
              </Link>
              <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-cream/80 hover:bg-white/5">
                <LogOut className="h-4 w-4" /> Déconnexion
              </button>
            </div>
          ) : (
            <Button asChild className="w-full bg-leaf text-forest hover:bg-leaf/90"><Link to="/auth">Se connecter</Link></Button>
          )}
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-border/60 bg-forest px-4 text-cream lg:h-16">
          <Link to="/" className="flex min-w-0 items-center gap-2 font-display text-lg font-black lg:hidden">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white">
              <img src={logoAsset.url} alt="AgroConnect" className="h-7 w-7 object-contain" />
            </span>
            <span className="truncate">AgroConnect</span>
          </Link>

          <div className="ml-auto flex items-center gap-1">
            {user ? (
              <>
                <Link to="/notifications" className="relative rounded-lg p-2 hover:bg-white/10" aria-label="Notifications">
                  <Bell className="h-5 w-5" />
                  {notifCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-forest">
                      {notifCount}
                    </span>
                  )}
                </Link>
                <Link to="/cart" className="relative rounded-lg p-2 hover:bg-white/10" aria-label="Panier">
                  <ShoppingBasket className="h-5 w-5" />
                  {cartCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-forest">
                      {cartCount}
                    </span>
                  )}
                </Link>
                <Link to="/profil" className="hidden rounded-lg p-2 hover:bg-white/10 lg:inline-block" aria-label="Profil">
                  <UserIcon className="h-5 w-5" />
                </Link>
              </>
            ) : (
              <Button asChild size="sm" className="bg-leaf text-forest hover:bg-leaf/90"><Link to="/auth">Se connecter</Link></Button>
            )}
          </div>
        </header>

        {/* Mobile drawer (full nav) */}
        {mobileMenu && (
          <div
            className="fixed inset-0 z-40 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby={drawerTitleId}
            id={drawerId}
          >
            <button
              type="button"
              className="absolute inset-0 bg-black/50"
              aria-label="Fermer le menu"
              tabIndex={-1}
              onClick={closeMenu}
            />
            <div
              ref={drawerRef}
              className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-forest text-cream shadow-2xl focus:outline-none"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <h2 id={drawerTitleId} className="font-display text-lg font-black">Menu</h2>
                <button
                  type="button"
                  onClick={closeMenu}
                  className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf"
                  aria-label="Fermer le menu"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="space-y-1 p-3 pb-6" aria-label="Menu complet">
                {visibleNav.map((n) => {
                  const active = isActive(location.pathname, n.to);
                  return (
                    <Link
                      key={n.to}
                      to={n.to}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-3 text-base font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf ${
                        active ? "bg-leaf text-forest" : "text-cream/90 hover:bg-white/5"
                      }`}
                    >
                      <n.icon className="h-5 w-5" aria-hidden="true" />
                      {n.label}
                    </Link>
                  );
                })}
                {user && (
                  <>
                    <Link
                      to="/profil"
                      aria-current={isActive(location.pathname, "/profil") ? "page" : undefined}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 text-base font-medium text-cream/90 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf"
                    >
                      <UserIcon className="h-5 w-5" aria-hidden="true" /> Mon profil
                    </Link>
                    <button
                      type="button"
                      onClick={signOut}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-base font-medium text-cream/90 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf"
                    >
                      <LogOut className="h-5 w-5" aria-hidden="true" /> Déconnexion
                    </button>
                  </>
                )}
              </nav>
            </div>
          </div>
        )}

        <main className="flex-1 pb-20 lg:pb-0">{children}</main>

        {/* Mobile bottom nav — role-aware + More button */}
        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border/60 bg-forest text-cream shadow-[0_-4px_20px_rgba(0,0,0,0.15)] lg:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          aria-label="Navigation principale"
        >
          {bottomItems.map((n) => {
            const active = isActive(location.pathname, n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                aria-current={active ? "page" : undefined}
                aria-label={n.label}
                className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf ${
                  active ? "text-leaf" : "text-cream/70 hover:text-cream"
                }`}
              >
                <n.icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate">{n.label}</span>
              </Link>
            );
          })}
          <button
            ref={plusBtnRef}
            type="button"
            onClick={() => setMobileMenu((v) => !v)}
            aria-expanded={mobileMenu}
            aria-controls={drawerId}
            aria-haspopup="dialog"
            aria-label={mobileMenu ? "Fermer le menu" : "Ouvrir le menu"}
            className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf ${
              mobileMenu ? "text-leaf" : "text-cream/70 hover:text-cream"
            }`}
          >
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
            Plus
          </button>
        </nav>
      </div>
    </div>
  );
}
