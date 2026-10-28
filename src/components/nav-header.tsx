import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Leaf, ShoppingBasket, LayoutDashboard, Users, User as UserIcon, Bell, LogOut, ShieldCheck, FileText, Truck, Wallet, Settings2, Package, AlertTriangle, UserCog, Database, MapPin } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function NavHeader() {
  const { user, roles, signOut } = useAuth();
  const { location } = useRouterState();
  const [cartCount, setCartCount] = useState(0);
  const [notifCount, setNotifCount] = useState(0);

  useEffect(() => {
    if (!user) { setCartCount(0); setNotifCount(0); return; }
    supabase.from("cart_items").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).then(({ count }) => setCartCount(count ?? 0));
    supabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).eq("read", false).then(({ count }) => setNotifCount(count ?? 0));
  }, [user, location.pathname]);

  const isAdmin = roles.includes("admin");
  const isPro = roles.some((r) => ["farmer", "cooperative", "transformer", "transporter"].includes(r));

  const nav = [
    { to: "/", label: "Marché", icon: ShoppingBasket },
    { to: "/cooperatives", label: "Coopératives", icon: Users },
    { to: "/jobs", label: "Emplois", icon: Users },
    { to: "/collecte", label: "Collecte des besoins", icon: Users },
    { to: "/trainings", label: "Formations", icon: Users },
    { to: "/alerts", label: "Alertes", icon: Bell },
    { to: "/points-focaux", label: "Points focaux", icon: MapPin },
    { to: "/dashboard", label: "Espace", icon: LayoutDashboard },
  ];


  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-cream/85 backdrop-blur">
      <div className="container-app flex h-16 items-center gap-6">
        <Link to="/" className="flex items-center gap-2 font-display text-xl font-black text-primary">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Leaf className="h-5 w-5" />
          </span>
          AgroConnect
        </Link>
        <nav className="hidden gap-1 md:flex">
          {nav.map((n) => {
            const active = location.pathname === n.to || (n.to !== "/" && location.pathname.startsWith(n.to));
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-primary/10 text-primary" : "text-foreground/70 hover:bg-muted hover:text-foreground"
                }`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          {user ? (
            <>
              {(isPro || isAdmin) && (
                <Link to="/cms" className="hidden md:inline-flex items-center gap-1 rounded-lg px-2 py-2 text-sm font-medium text-foreground/70 hover:bg-muted hover:text-foreground" title="Contenu (CMS)">
                  <FileText className="h-4 w-4" />
                  <span className="hidden lg:inline">CMS</span>
                </Link>
              )}
              {isAdmin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="hidden md:inline-flex items-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-primary hover:bg-primary/10" title="Menu admin">
                      <ShieldCheck className="h-4 w-4" />
                      <span className="hidden lg:inline">Admin</span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>Console admin</DropdownMenuLabel>
                    <DropdownMenuItem asChild><Link to="/admin"><LayoutDashboard className="mr-2 h-4 w-4" />Vue d'ensemble</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/admin"><Package className="mr-2 h-4 w-4" />Commandes</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/admin"><AlertTriangle className="mr-2 h-4 w-4" />Litiges</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/admin"><Truck className="mr-2 h-4 w-4" />Agences</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/admin"><UserCog className="mr-2 h-4 w-4" />Utilisateurs & rôles</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/admin"><Wallet className="mr-2 h-4 w-4" />Transactions</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/admin"><Settings2 className="mr-2 h-4 w-4" />Paramètres</Link></DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild><Link to="/admin/focal-points"><Users className="mr-2 h-4 w-4" />Points focaux</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/deliveries"><Truck className="mr-2 h-4 w-4" />Livraisons</Link></DropdownMenuItem>
                    <DropdownMenuItem asChild><Link to="/cms"><FileText className="mr-2 h-4 w-4" />CMS contenu</Link></DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Link to="/notifications" className="relative rounded-lg p-2 hover:bg-muted" aria-label="Notifications">

                <Bell className="h-5 w-5" />
                {notifCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                    {notifCount}
                  </span>
                )}
              </Link>
              <Link to="/cart" className="relative rounded-lg p-2 hover:bg-muted" aria-label="Panier">
                <ShoppingBasket className="h-5 w-5" />
                {cartCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-gold-foreground">
                    {cartCount}
                  </span>
                )}
              </Link>
              <Link to="/profil" className="rounded-lg p-2 hover:bg-muted" aria-label="Profil">
                <UserIcon className="h-5 w-5" />
              </Link>
              <Button variant="ghost" size="icon" onClick={signOut} aria-label="Déconnexion">
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button asChild size="sm"><Link to="/auth">Se connecter</Link></Button>
          )}
        </div>
      </div>
      {/* Mobile secondary nav */}
      <nav className="flex overflow-x-auto border-t border-border/50 md:hidden">
        {nav.map((n) => {
          const active = location.pathname === n.to || (n.to !== "/" && location.pathname.startsWith(n.to));
          return (
            <Link key={n.to} to={n.to}
              className={`flex-1 whitespace-nowrap px-3 py-2 text-center text-xs font-medium ${
                active ? "text-primary" : "text-muted-foreground"
              }`}>
              <n.icon className="mx-auto mb-0.5 h-4 w-4" />
              {n.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
