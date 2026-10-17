import { Leaf, ShoppingBasket, User, Landmark, Bell, CloudSun, Bot, Package, Wallet } from "lucide-react";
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

export const MOBILE_BOTTOM: NavItem[] = [
  { to: "/", label: "Marché", icon: ShoppingBasket },
  { to: "/alerts", label: "Climat", icon: CloudSun },
  { to: "/agribot", label: "AgriBot", icon: Bot },
  { to: "/orders", label: "Commandes", icon: Package },
  { to: "/wallet", label: "Portefeuille", icon: Wallet },
];

export function bottomNavForUser(
  isAuthenticated: boolean, roles: Role[],
): NavItem[] {
  if (isAuthenticated && hasAny(roles, ["institution"])) {
    return [
      { to: "/institution", label: "Institution", icon: Landmark, auth: true },
      { to: "/notifications", label: "Alertes", icon: Bell, auth: true },
      { to: "/profil", label: "Profil", icon: User, auth: true },
    ];
  }
  return MOBILE_BOTTOM;
}
