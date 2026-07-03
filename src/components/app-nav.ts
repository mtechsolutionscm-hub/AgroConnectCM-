import {
  Leaf, ShoppingBasket, LayoutDashboard, Users, Sparkles,
  TrendingUp, GraduationCap, Briefcase, CloudRain, Wallet, Pencil,
  Truck, Factory, Sprout, ShieldCheck, PiggyBank, Package, Bell,
  User,
} from "lucide-react";

// Aligned with DB app_role enum (+ "coop" alias for backwards-compat with legacy code)
export type Role = "admin" | "customer" | "farmer" | "transformer" | "transporter" | "cooperative" | "coop";
export type NavItem = {
  to: string;
  label: string;
  icon: typeof Leaf;
  auth?: boolean;
  roles?: Role[];
  hideForRoles?: Role[]; // NEW: explicit deny-list, e.g. hide cart from admin/transporter
};

// Normalize "coop" (legacy) → "cooperative" (DB)
const normalize = (r: Role): Role => (r === "coop" ? "cooperative" : r);
const eq = (a: Role, b: Role) => normalize(a) === normalize(b);

const BUYER_ROLES: Role[] = ["customer", "farmer", "transformer", "cooperative"];
const SELLER_ROLES: Role[] = ["farmer", "transformer", "cooperative"];

export const NAV: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket, hideForRoles: ["admin", "transporter"] },
  { to: "/prix", label: "Prix marché", icon: TrendingUp },
  { to: "/agribot", label: "AgriBot", icon: Sparkles, auth: true, roles: ["farmer", "transformer", "cooperative"] },
  { to: "/alerts", label: "Climat", icon: CloudRain, roles: ["admin", "farmer", "transformer", "transporter", "cooperative"] },
  { to: "/trainings", label: "Formations", icon: GraduationCap, hideForRoles: ["admin"] },
  { to: "/jobs", label: "Emplois", icon: Briefcase, hideForRoles: ["admin"] },
  { to: "/cooperatives", label: "Coopératives", icon: Users, hideForRoles: ["admin", "transporter"] },
  { to: "/credit", label: "Crédit", icon: Wallet, auth: true, roles: ["farmer", "cooperative", "transformer"] },
  { to: "/wallet", label: "Portefeuille", icon: PiggyBank, auth: true, hideForRoles: ["admin"] },
  { to: "/orders", label: "Commandes", icon: Package, auth: true, roles: BUYER_ROLES },
  { to: "/deliveries", label: "Livraisons", icon: Truck, auth: true, roles: ["admin", "transporter"] },
  { to: "/dashboard", label: "Espace", icon: LayoutDashboard, auth: true, hideForRoles: ["admin"] },
  { to: "/notifications", label: "Notifications", icon: Bell, auth: true },
  { to: "/cms", label: "CMS contenu", icon: Pencil, auth: true, roles: ["admin"] },
  { to: "/admin", label: "Administration", icon: ShieldCheck, auth: true, roles: ["admin"] },
];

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

const hasAny = (roles: Role[], allowed: Role[]) =>
  roles.some((r) => allowed.some((a) => eq(r, a)));

/** Should the cart/checkout affordance appear for this user? */
export function canShop(roles: Role[]): boolean {
  // Anyone signed in with no role, or with a buyer role. Admins & pure transporters: no.
  if (roles.length === 0) return true;
  if (hasAny(roles, ["admin"]) && !hasAny(roles, BUYER_ROLES)) return false;
  if (hasAny(roles, ["transporter"]) && !hasAny(roles, BUYER_ROLES)) return false;
  return hasAny(roles, BUYER_ROLES);
}

/** True if user is allowed to view a given nav item.
 *  Multi-role users see a module as soon as ANY of their roles qualifies it.
 */
export function isAllowed(item: NavItem, isAuthenticated: boolean, roles: Role[]): boolean {
  if (item.auth && !isAuthenticated) return false;
  // Explicit allow-list wins: any matching role shows the item.
  if (item.roles && item.roles.length) {
    if (!isAuthenticated) return false;
    return hasAny(roles, item.roles);
  }
  // No allow-list: hide only when EVERY role the user holds is in hideForRoles.
  if (item.hideForRoles && roles.length) {
    const allHidden = roles.every((r) => item.hideForRoles!.some((h) => eq(r, h)));
    if (allHidden) return false;
  }
  return true;
}

/**
 * Filter NAV entries visible in sidebar + drawer for the given user/roles.
 */
export function filterNavForUser(
  nav: NavItem[],
  isAuthenticated: boolean,
  roles: Role[],
): NavItem[] {
  return nav.filter((n) => isAllowed(n, isAuthenticated, roles));
}

/**
 * Compute the 4 role-aware quick-access items for the mobile bottom bar.
 */
export function bottomNavForUser(
  isAuthenticated: boolean,
  roles: Role[],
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
