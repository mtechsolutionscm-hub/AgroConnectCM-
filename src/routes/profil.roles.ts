import { User, Shield, Sprout, Users, type LucideIcon } from "lucide-react";

export type RoleMeta = { label: string; icon: LucideIcon; color: string };

export const ROLE_META: Record<string, RoleMeta> = {
  customer: { label: "Client", icon: User, color: "bg-blue-500/15 text-blue-700 dark:text-blue-300" },
  farmer: { label: "Producteur", icon: Sprout, color: "bg-green-500/15 text-green-700 dark:text-green-300" },
  cooperative: { label: "Coopérative", icon: Users, color: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  coop: { label: "Coopérative", icon: Users, color: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  transformer: { label: "Transformateur", icon: Sprout, color: "bg-purple-500/15 text-purple-700 dark:text-purple-300" },
  transporter: { label: "Transporteur", icon: User, color: "bg-teal-500/15 text-teal-700 dark:text-teal-300" },
  admin: { label: "Admin", icon: Shield, color: "bg-red-500/15 text-red-700 dark:text-red-300" },
};

export const FALLBACK_META: RoleMeta = { label: "Rôle", icon: User, color: "bg-muted text-muted-foreground" };

export function getRoleMeta(role: string): RoleMeta {
  return ROLE_META[role] ?? FALLBACK_META;
}

/** Roles a user may self-assign from the /profil "Devenir…" section. */
export const SELF_ASSIGNABLE_ROLES = ["farmer", "cooperative", "transformer", "transporter"] as const;
