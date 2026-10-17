import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { useCommissionPct } from "@/hooks/use-commission-pct";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft, Bell, LogOut, User as UserIcon, X, MoreHorizontal, ShoppingBasket,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import logoAsset from "@/assets/agroconnect-logo.png.asset.json";
import {
  NAV, bottomNavForUser, filterNavForUser, canShop,
  type Role, type NavItem,
} from "@/components/app-nav";
import { ModuleGate } from "@/components/module-gate";
import { useEcoMode } from "@/hooks/use-eco-mode";
import { Leaf } from "lucide-react";

function isActive(pathname: string, to: string) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(to + "/");
}

export function AppShell({ children }: { children: ReactNode }) {
  const commissionPct = useCommissionPct();
  const { eco, toggle: toggleEco } = useEcoMode();
  const { user, roles: authRoles, signOut } = useAuth();
  const { location } = useRouterState();
  const router = useRouter();
  const canGoBack = location.pathname !== "/";
  const goBack = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    } else {
      router.navigate({ to: "/" });
    }
  }, [router]);
  const [cartCount, setCartCount] = useState(0);
  const [notifCount, setNotifCount] = useState(0);
  const [mobileMenu, setMobileMenu] = useState(false);
  const roles = authRoles as Role[];
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const plusBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerTitleId = useId();
  const drawerId = useId();

  useEffect(() => {
    if (!user) { setCartCount(0); setNotifCount(0); return; }
    supabase.from("cart_items").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).then(({ count }) => setCartCount(count ?? 0));
    supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).eq("read", false).then(({ count }) => setNotifCount(count ?? 0));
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

  const visibleNav = filterNavForUser(NAV, !!user, roles);
  const bottomItems = useMemo<NavItem[]>(
    () => bottomNavForUser(!!user, roles),
    [user, roles],
  );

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
          {canGoBack && (
            <button
              type="button"
              onClick={goBack}
              aria-label="Retour"
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          <Link to="/" className="flex min-w-0 items-center gap-2 font-display text-lg font-black lg:hidden">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white">
              <img src={logoAsset.url} alt="AgroConnect" className="h-7 w-7 object-contain" />
            </span>
            <span className="truncate">AgroConnect</span>
          </Link>

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={toggleEco}
              aria-pressed={eco}
              title={eco ? "Mode éco-données activé : photos chargées à la demande" : "Activer le mode éco-données"}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold ${eco ? "bg-leaf text-forest" : "hover:bg-white/10"}`}
            >
              <Leaf className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Éco</span>
            </button>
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
                {canShop(roles) && (
                  <Link to="/cart" className="relative rounded-lg p-2 hover:bg-white/10" aria-label="Panier">
                    <ShoppingBasket className="h-5 w-5" />
                    {cartCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-forest">
                        {cartCount}
                      </span>
                    )}
                  </Link>
                )}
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

        <main className="flex-1 pb-20 lg:pb-0"><ModuleGate>{children}</ModuleGate></main>

        {/* Footer légal */}
        <footer className="border-t border-border/60 bg-background px-4 py-6 pb-24 text-xs text-muted-foreground lg:pb-6">
          <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
            <p>© {new Date().getFullYear()} AgroConnect · Commission plateforme {commissionPct ?? "…"} % sur les articles vendus</p>
            <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              <Link to="/terms" className="hover:text-foreground hover:underline">Conditions d'utilisation</Link>
              <Link to="/privacy" className="hover:text-foreground hover:underline">Confidentialité</Link>
              <Link to="/support" className="hover:text-foreground hover:underline">Support</Link>
            </nav>
          </div>
        </footer>


        {/* Mobile bottom nav — Marché, Vendre, Profil, Panier, Plus */}
        <nav
          className={`fixed inset-x-0 bottom-0 z-30 grid ${bottomItems.length >= 5 ? "grid-cols-6" : "grid-cols-4"} border-t border-border/60 bg-forest text-cream shadow-lift lg:hidden`}
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          aria-label="Navigation principale"
        >
          {bottomItems.map((n) => {
            const active = isActive(location.pathname, n.to);
            const isSell = n.to === "/sell";
            const isCart = n.to === "/cart";
            return (
              <Link
                key={n.to}
                to={n.to}
                aria-current={active ? "page" : undefined}
                aria-label={n.label}
                className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf ${
                  active ? "text-leaf" : "text-cream/70 hover:text-cream"
                }`}
              >
                {isSell ? (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-leaf text-forest shadow-md">
                    <n.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="relative">
                    <n.icon className="h-5 w-5" aria-hidden="true" />
                    {isCart && cartCount > 0 && (
                      <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-forest">
                        {cartCount}
                      </span>
                    )}
                  </span>
                )}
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
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf ${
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
