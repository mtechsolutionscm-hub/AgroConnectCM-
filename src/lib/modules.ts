/**
 * Registre unique des modules de l'application.
 *
 * Chaque module déclare ici :
 *  - le chemin (path) et une éventuelle correspondance de préfixe
 *  - le libellé et l'icône utilisés dans la navigation
 *  - les rôles autorisés (roles) ou explicitement masqués (hideForRoles)
 *  - un préchargement (prefetch) pour amorcer le cache react-query
 *
 * Toute règle d'accès / d'affichage doit venir d'ici : la navigation
 * (`app-nav.ts`), le préchargement (`use-prefetch-modules.ts`) et la
 * garde de route (`<ModuleGate />`) consomment tous ce même registre.
 */
import {
  Leaf, ShoppingBasket, LayoutDashboard, Users, Sparkles,
  TrendingUp, GraduationCap, Briefcase, CloudRain, Wallet, Pencil,
  Truck, Package, Bell, ShieldCheck, PiggyBank, User, LifeBuoy, MapPin,
  Landmark, Tractor, Newspaper, CalendarDays,
} from "lucide-react";
import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Role =
  | "admin" | "customer" | "farmer"
  | "transformer" | "transporter" | "cooperative" | "coop"
  | "institution";

const normalize = (r: Role): Role => (r === "coop" ? "cooperative" : r);
const eq = (a: Role, b: Role) => normalize(a) === normalize(b);
const hasAny = (roles: Role[], allowed: Role[]) =>
  roles.some((r) => allowed.some((a) => eq(r, a)));

export const BUYER_ROLES: Role[] = ["customer", "farmer", "transformer", "cooperative"];
export const SELLER_ROLES: Role[] = ["farmer", "transformer", "cooperative"];

export type PrefetchCtx = { userId: string; roles: Role[]; qc: QueryClient };

export type ModuleDef = {
  /** Identifiant technique */
  id: string;
  /** URL principale du module (racine) */
  path: string;
  /** Préfixes additionnels considérés comme faisant partie du module. */
  matches?: string[];
  label: string;
  icon: typeof Leaf;
  /** Nécessite d'être authentifié. */
  auth?: boolean;
  /** Rôles autorisés (allow-list). Vide = tout le monde. */
  roles?: Role[];
  /** Rôles explicitement masqués si aucune allow-list. */
  hideForRoles?: Role[];
  /** Doit apparaître dans la navigation ? */
  showInNav?: boolean;
  /** Optionnel : préchargement des données du module. */
  prefetch?: (ctx: PrefetchCtx) => Promise<unknown>;
};

const STALE = 60_000;

export const MODULES: ModuleDef[] = [
  {
    id: "market", path: "/", label: "Marché", icon: ShoppingBasket,
    hideForRoles: ["admin", "transporter", "institution"], showInNav: true,
  },
  {
    id: "prix", path: "/prix", label: "Prix marché", icon: TrendingUp, showInNav: true,
    hideForRoles: ["institution"],
  },
  {
    id: "agribot", path: "/agribot", label: "AgriBot", icon: Sparkles,
    showInNav: true,
  },
  {
    id: "alerts", path: "/alerts", label: "Climat", icon: CloudRain,
    showInNav: true,
    prefetch: ({ qc }) => qc.prefetchQuery({
      queryKey: ["alerts"], staleTime: STALE,
      queryFn: async () => (await supabase.from("climate_alerts").select("*")
        .order("created_at", { ascending: false }).limit(50)).data ?? [],
    }),
  },
  {
    id: "trainings", path: "/trainings", label: "Formations", icon: GraduationCap,
    hideForRoles: ["admin", "institution"], showInNav: true,
    prefetch: ({ qc }) => qc.prefetchQuery({
      queryKey: ["trainings"], staleTime: STALE,
      queryFn: async () => (await supabase.from("training_modules")
        .select("*").eq("is_published", true)).data ?? [],
    }),
  },
  {
    id: "jobs", path: "/jobs", label: "Emplois", icon: Briefcase,
    hideForRoles: ["admin", "institution"], showInNav: true,
    prefetch: ({ qc }) => qc.prefetchQuery({
      queryKey: ["jobs"], staleTime: STALE,
      queryFn: async () => (await supabase.from("jobs").select("*")
        .order("created_at", { ascending: false })).data ?? [],
    }),
  },
  {
    id: "coops", path: "/cooperatives", label: "Coopératives", icon: Users,
    hideForRoles: ["admin", "transporter", "institution"], showInNav: true,
    prefetch: ({ qc }) => qc.prefetchQuery({
      queryKey: ["coops"], staleTime: STALE,
      queryFn: async () => (await supabase.from("cooperatives").select("*")
        .order("created_at", { ascending: false })).data ?? [],
    }),
  },
  {
    id: "equipements", path: "/equipements", label: "Équipements", icon: Tractor,
    hideForRoles: ["institution"], showInNav: true,
  },
  {
    id: "news", path: "/actualites", label: "Actualités", icon: Newspaper, showInNav: true,
  },
  {
    id: "agenda", path: "/agenda", label: "Agenda B2B", icon: CalendarDays, showInNav: true,
  },
  {
    id: "credit", path: "/credit", label: "Crédit", icon: Wallet,
    auth: true, roles: ["farmer", "cooperative", "transformer"], showInNav: true,
  },
  {
    id: "wallet", path: "/wallet", label: "Portefeuille", icon: PiggyBank,
    auth: true, hideForRoles: ["admin", "institution"], showInNav: true,
    prefetch: ({ qc, userId }) => qc.prefetchQuery({
      queryKey: ["wallets", userId, "user"], staleTime: STALE,
      queryFn: async () => (await supabase.from("wallets").select("*")
        .eq("owner_kind", "user").eq("owner_id", userId)).data ?? [],
    }),
  },
  {
    id: "orders", path: "/orders", label: "Commandes", icon: Package,
    auth: true, roles: BUYER_ROLES, showInNav: true,
    prefetch: ({ qc, userId }) => qc.prefetchQuery({
      queryKey: ["orders", userId], staleTime: STALE,
      queryFn: async () => (await supabase.from("orders").select("*")
        .eq("buyer_id", userId).order("created_at", { ascending: false }).limit(50)).data ?? [],
    }),
  },
  {
    id: "cart", path: "/cart", label: "Panier", icon: ShoppingBasket,
    auth: true, roles: BUYER_ROLES,
    prefetch: ({ qc, userId }) => qc.prefetchQuery({
      queryKey: ["cart", userId], staleTime: STALE,
      queryFn: async () => (await supabase.from("cart_items")
        .select("*, listings(*)").eq("user_id", userId)).data ?? [],
    }),
  },
  {
    id: "checkout", path: "/checkout", label: "Paiement", icon: ShoppingBasket,
    auth: true, roles: BUYER_ROLES,
  },
  {
    id: "deliveries", path: "/deliveries", label: "Livraisons", icon: Truck,
    auth: true, roles: ["admin", "transporter"], showInNav: true,
    prefetch: ({ qc, userId }) => qc.prefetchQuery({
      queryKey: ["my-agency", userId], staleTime: STALE,
      queryFn: async () => (await supabase.from("delivery_agencies")
        .select("*").eq("owner_id", userId).maybeSingle()).data,
    }),
  },
  {
    id: "dashboard", path: "/dashboard", label: "Espace", icon: LayoutDashboard,
    auth: true, hideForRoles: ["admin", "institution"], showInNav: true,
    prefetch: ({ qc, userId, roles }) => {
      if (hasAny(roles, SELLER_ROLES)) {
        return qc.prefetchQuery({
          queryKey: ["my-listings", userId], staleTime: STALE,
          queryFn: async () => (await supabase.from("listings").select("*")
            .eq("seller_id", userId).order("created_at", { ascending: false })).data ?? [],
        });
      }
      return Promise.resolve();
    },
  },
  {
    id: "notifications", path: "/notifications", label: "Notifications", icon: Bell,
    auth: true, showInNav: true,
    prefetch: ({ qc, userId }) => qc.prefetchQuery({
      queryKey: ["notifs", userId], staleTime: STALE,
      queryFn: async () => (await supabase.from("notifications").select("*")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(50)).data ?? [],
    }),
  },
  {
    id: "cms", path: "/cms", label: "CMS contenu", icon: Pencil,
    auth: true, roles: ["admin"], showInNav: true,
  },
  {
    id: "admin", path: "/admin", label: "Administration", icon: ShieldCheck,
    auth: true, roles: ["admin"], showInNav: true,
    matches: ["/admin"],
  },
  {
    id: "institution", path: "/institution", label: "Institution", icon: Landmark,
    auth: true, roles: ["institution", "admin"], showInNav: true,
  },
  { id: "profil", path: "/profil", label: "Profil", icon: User, auth: true },
  { id: "track", path: "/track", label: "Suivre commande", icon: MapPin },
  { id: "support", path: "/support", label: "Support", icon: LifeBuoy },

];

/** Autorisation d'un module pour un utilisateur donné. */
export function isModuleAllowed(mod: ModuleDef, isAuth: boolean, roles: Role[]): boolean {
  if (mod.auth && !isAuth) return false;
  if (mod.roles && mod.roles.length) {
    if (!isAuth) return false;
    return hasAny(roles, mod.roles);
  }
  if (mod.hideForRoles && roles.length) {
    const allHidden = roles.every((r) => mod.hideForRoles!.some((h) => eq(r, h)));
    if (allHidden) return false;
  }
  return true;
}

/** Retrouve le module correspondant à un pathname (préfixe le plus long). */
export function moduleForPath(pathname: string): ModuleDef | undefined {
  let best: ModuleDef | undefined;
  let bestLen = -1;
  for (const m of MODULES) {
    const candidates = [m.path, ...(m.matches ?? [])];
    for (const p of candidates) {
      const match = p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(p + "/");
      if (match && p.length > bestLen) { best = m; bestLen = p.length; }
    }
  }
  return best;
}

/** Modules autorisés pour l'utilisateur (utilisé par le préchargement). */
export function allowedModules(isAuth: boolean, roles: Role[]): ModuleDef[] {
  return MODULES.filter((m) => isModuleAllowed(m, isAuth, roles));
}
