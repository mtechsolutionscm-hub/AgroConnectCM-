import {
  Leaf, ShoppingBasket, LayoutDashboard, Users, Sparkles,
  TrendingUp, GraduationCap, Briefcase, CloudRain, Wallet, Pencil,
  Truck, Factory, Sprout, ShieldCheck, PiggyBank,
} from "lucide-react";

export type Role = "admin" | "customer" | "farmer" | "transformer" | "transporter" | "coop";
export type NavItem = {
  to: string;
  label: string;
  icon: typeof Leaf;
  auth?: boolean;
  roles?: Role[];
};

export const NAV: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket },
  { to: "/prix", label: "Prix marché", icon: TrendingUp },
  { to: "/agribot", label: "AgriBot", icon: Sparkles, auth: true, roles: ["admin", "farmer", "transformer", "coop"] },
  { to: "/alerts", label: "Climat", icon: CloudRain, roles: ["admin", "farmer", "transformer", "transporter", "coop"] },
  { to: "/trainings", label: "Formations", icon: GraduationCap },
  { to: "/jobs", label: "Emplois", icon: Briefcase },
  { to: "/cooperatives", label: "Coopératives", icon: Users },
  { to: "/credit", label: "Crédit", icon: Wallet, auth: true, roles: ["admin", "farmer", "coop", "transformer"] },
  { to: "/wallet", label: "Portefeuille", icon: PiggyBank, auth: true },
  { to: "/orders", label: "Commandes", icon: ShoppingBasket, auth: true },
  { to: "/deliveries", label: "Livraisons", icon: Truck, auth: true, roles: ["admin", "transporter"] },
  { to: "/dashboard", label: "Espace", icon: LayoutDashboard, auth: true },
  { to: "/cms", label: "CMS contenu", icon: Pencil, auth: true },
];

export const ROLE_PRIMARY: Record<Role, NavItem[]> = {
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

export const GUEST_BOTTOM: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket },
  { to: "/prix", label: "Prix", icon: TrendingUp },
  { to: "/cooperatives", label: "Coops", icon: Users },
];

export function dedupe(items: NavItem[]): NavItem[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.to) ? false : (seen.add(i.to), true)));
}

/**
 * Filter NAV entries visible in sidebar + drawer for the given user/roles.
 * - `auth: true` items require a signed-in user.
 * - `roles: [...]` items require the user to hold at least one listed role.
 * - Items without `roles` are visible to everyone (respecting `auth`).
 */
export function filterNavForUser(
  nav: NavItem[],
  isAuthenticated: boolean,
  roles: Role[],
): NavItem[] {
  return nav.filter((n) => {
    if (n.auth && !isAuthenticated) return false;
    if (!n.roles) return true;
    if (!isAuthenticated) return false;
    return roles.some((r) => n.roles!.includes(r));
  });
}

/**
 * Compute the 3 role-aware quick-access items for the mobile bottom bar.
 */
export function bottomNavForUser(
  isAuthenticated: boolean,
  roles: Role[],
): NavItem[] {
  if (!isAuthenticated) return GUEST_BOTTOM;
  const primary = roles.flatMap((r) => ROLE_PRIMARY[r] ?? []);
  const base: NavItem[] = primary.length
    ? primary
    : [
        { to: "/", label: "Marché", icon: ShoppingBasket },
        { to: "/dashboard", label: "Espace", icon: LayoutDashboard },
        { to: "/agribot", label: "AgriBot", icon: Sparkles },
      ];
  return dedupe(base).slice(0, 3);
}
