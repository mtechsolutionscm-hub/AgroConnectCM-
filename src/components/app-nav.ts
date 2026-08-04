import {
  Leaf, ShoppingBasket, LayoutDashboard, Users, Sparkles,
  TrendingUp, Wallet, Truck, Factory, Sprout, ShieldCheck,
  PiggyBank, Package, Bell, Pencil, User, Plus, ShoppingCart,
} from "lucide-react";
import {
  MODULES, isModuleAllowed as isAllowedModule,
  BUYER_ROLES, type Role, type ModuleDef,
} from "@/lib/modules";

// Ré-exports pour compatibilité ascendante.
export type { Role } from "@/lib/modules";
export type NavItem = {
  to: string;
  label: string;
  icon: typeof Leaf;
  auth?: boolean;
  roles?: Role[];
  hideForRoles?: Role[];
};

const normalize = (r: Role): Role => (r === "coop" ? "cooperative" : r);
const eq = (a: Role, b: Role) => normalize(a) === normalize(b);
const hasAny = (roles: Role[], allowed: Role[]) =>
  roles.some((r) => allowed.some((a) => eq(r, a)));

const modToItem = (m: ModuleDef): NavItem => ({
  to: m.path, label: m.label, icon: m.icon,
  auth: m.auth, roles: m.roles, hideForRoles: m.hideForRoles,
});

/** Dérivé du registre : liste des modules affichés dans la navigation. */
export const NAV: NavItem[] = MODULES.filter((m) => m.showInNav).map(modToItem);

export const ROLE_PRIMARY: Record<Role, NavItem[]> = {
  admin: [
    { to: "/admin", label: "Admin", icon: ShieldCheck },
    { to: "/notifications", label: "Alertes", icon: Bell },
    { to: "/prix", label: "Prix", icon: TrendingUp },
    { to: "/cms", label: "CMS", icon: Pencil },
  ],
  farmer: [
    { to: "/dashboard", label: "Ferme", icon: Sprout },
    { to: "/prix", label: "Prix", icon: TrendingUp },
    { to: "/agribot", label: "AgriBot", icon: Sparkles },
    { to: "/wallet", label: "Solde", icon: PiggyBank },
  ],
  transformer: [
    { to: "/dashboard", label: "Atelier", icon: Factory },
    { to: "/", label: "Marché", icon: ShoppingBasket },
    { to: "/agribot", label: "AgriBot", icon: Sparkles },
    { to: "/orders", label: "Commandes", icon: Package },
  ],
  transporter: [
    { to: "/deliveries", label: "Livraisons", icon: Truck },
    { to: "/notifications", label: "Alertes", icon: Bell },
    { to: "/wallet", label: "Solde", icon: PiggyBank },
    { to: "/prix", label: "Prix", icon: TrendingUp },
  ],
  cooperative: [
    { to: "/dashboard", label: "Coop", icon: Users },
    { to: "/cooperatives", label: "Réseau", icon: Users },
    { to: "/prix", label: "Prix", icon: TrendingUp },
    { to: "/wallet", label: "Solde", icon: PiggyBank },
  ],
  coop: [
    { to: "/dashboard", label: "Coop", icon: Users },
    { to: "/cooperatives", label: "Réseau", icon: Users },
    { to: "/prix", label: "Prix", icon: TrendingUp },
    { to: "/wallet", label: "Solde", icon: PiggyBank },
  ],
  customer: [
    { to: "/", label: "Marché", icon: ShoppingBasket },
    { to: "/cart", label: "Panier", icon: ShoppingBasket },
    { to: "/orders", label: "Commandes", icon: Package },
    { to: "/profil", label: "Profil", icon: User },
  ],
  institution: [
    { to: "/institution", label: "MINADER", icon: ShieldCheck },
    { to: "/cooperatives", label: "Coops", icon: Users },
    { to: "/prix", label: "Prix", icon: TrendingUp },
    { to: "/notifications", label: "Alertes", icon: Bell },
  ],
};

export const GUEST_BOTTOM: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket },
  { to: "/prix", label: "Prix", icon: TrendingUp },
  { to: "/cooperatives", label: "Coops", icon: Users },
  { to: "/auth", label: "Compte", icon: User },
];

export function dedupe(items: NavItem[]): NavItem[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.to) ? false : (seen.add(i.to), true)));
}

export function canShop(roles: Role[]): boolean {
  if (roles.length === 0) return true;
  if (hasAny(roles, ["admin"]) && !hasAny(roles, BUYER_ROLES)) return false;
  if (hasAny(roles, ["transporter"]) && !hasAny(roles, BUYER_ROLES)) return false;
  return hasAny(roles, BUYER_ROLES);
}

/** Autorisation d'un item de navigation — délègue au registre des modules. */
export function isAllowed(item: NavItem, isAuthenticated: boolean, roles: Role[]): boolean {
  const mod = MODULES.find((m) => m.path === item.to);
  if (mod) return isAllowedModule(mod, isAuthenticated, roles);
  // Item hors registre : logique locale de secours.
  if (item.auth && !isAuthenticated) return false;
  if (item.roles?.length) return isAuthenticated && hasAny(roles, item.roles);
  if (item.hideForRoles && roles.length) {
    if (roles.every((r) => item.hideForRoles!.some((h) => eq(r, h)))) return false;
  }
  return true;
}

export function filterNavForUser(
  nav: NavItem[], isAuthenticated: boolean, roles: Role[],
): NavItem[] {
  return nav.filter((n) => isAllowed(n, isAuthenticated, roles));
}

export function bottomNavForUser(
  isAuthenticated: boolean, roles: Role[],
): NavItem[] {
  if (!isAuthenticated) return GUEST_BOTTOM;
  const primary = roles.flatMap((r) => ROLE_PRIMARY[normalize(r)] ?? []);
  const base: NavItem[] = primary.length
    ? primary
    : [
        { to: "/", label: "Marché", icon: ShoppingBasket },
        { to: "/dashboard", label: "Espace", icon: LayoutDashboard },
        { to: "/agribot", label: "AgriBot", icon: Sparkles },
        { to: "/profil", label: "Profil", icon: User },
      ];
  return dedupe([...base, { to: "/profil", label: "Profil", icon: User }]).slice(0, 4);
}
