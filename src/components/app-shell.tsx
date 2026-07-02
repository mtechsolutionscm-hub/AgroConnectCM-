import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  Leaf, ShoppingBasket, LayoutDashboard, Users, Bell, LogOut, Sparkles,
  TrendingUp, GraduationCap, Briefcase, CloudRain, Wallet, User as UserIcon, Menu, X,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import logoAsset from "@/assets/agroconnect-logo.png.asset.json";


type NavItem = { to: string; label: string; icon: typeof Leaf; auth?: boolean };

const NAV: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket },
  { to: "/prix", label: "Prix marché", icon: TrendingUp },
  { to: "/agribot", label: "AgriBot", icon: Sparkles, auth: true },
  { to: "/alerts", label: "Climat", icon: CloudRain },
  { to: "/trainings", label: "Formations", icon: GraduationCap },
  { to: "/jobs", label: "Emplois", icon: Briefcase },
  { to: "/cooperatives", label: "Coopératives", icon: Users },
  { to: "/credit", label: "Crédit", icon: Wallet, auth: true },
  { to: "/dashboard", label: "Espace", icon: LayoutDashboard, auth: true },
];

const MOBILE_BOTTOM: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket },
  { to: "/prix", label: "Prix", icon: TrendingUp },
  { to: "/agribot", label: "AgriBot", icon: Sparkles },
  { to: "/dashboard", label: "Espace", icon: LayoutDashboard },
];

function isActive(pathname: string, to: string) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(to + "/");
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const { location } = useRouterState();
  const [cartCount, setCartCount] = useState(0);
  const [notifCount, setNotifCount] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    if (!user) { setCartCount(0); setNotifCount(0); return; }
    supabase.from("cart_items").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).then(({ count }) => setCartCount(count ?? 0));
    supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).eq("read", false).then(({ count }) => setNotifCount(count ?? 0));
  }, [user, location.pathname]);

  useEffect(() => { setMobileMenu(false); }, [location.pathname]);

  const visibleNav = NAV.filter((n) => !n.auth || user);

  return (
    <div className="flex min-h-screen bg-cream">
      {/* Desktop sidebar */}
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
          <button
            onClick={() => setMobileMenu((v) => !v)}
            className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 hover:bg-white/15 lg:hidden"
            aria-label="Menu"
          >
            {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link to="/" className="flex items-center gap-2 font-display text-lg font-black lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-white">
              <img src={logoAsset.url} alt="AgroConnect" className="h-7 w-7 object-contain" />
            </span>
            AgroConnect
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

        {/* Mobile drawer */}
        {mobileMenu && (
          <div className="fixed inset-0 top-14 z-30 bg-forest/95 backdrop-blur lg:hidden">
            <nav className="space-y-1 p-4">
              {visibleNav.map((n) => {
                const active = isActive(location.pathname, n.to);
                return (
                  <Link
                    key={n.to}
                    to={n.to}
                    className={`flex items-center gap-3 rounded-xl px-3 py-3 text-base font-medium ${
                      active ? "bg-leaf text-forest" : "text-cream/90 hover:bg-white/5"
                    }`}
                  >
                    <n.icon className="h-5 w-5" />
                    {n.label}
                  </Link>
                );
              })}
              {user && (
                <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-base font-medium text-cream/90 hover:bg-white/5">
                  <LogOut className="h-5 w-5" /> Déconnexion
                </button>
              )}
            </nav>
          </div>
        )}

        <main className="flex-1 pb-20 lg:pb-0">{children}</main>

        {/* Mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border/60 bg-forest text-cream lg:hidden">
          {MOBILE_BOTTOM.map((n) => {
            const active = isActive(location.pathname, n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold ${
                  active ? "text-leaf" : "text-cream/70"
                }`}
              >
                <n.icon className="h-5 w-5" />
                {n.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
