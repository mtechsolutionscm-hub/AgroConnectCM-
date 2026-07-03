import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { allowedModules, type Role } from "@/lib/modules";
import type { AppRole } from "@/hooks/use-auth";

/**
 * Précharge en tâche de fond les données des modules autorisés pour
 * l'utilisateur courant, en s'appuyant sur le registre unique
 * (`src/lib/modules.ts`).
 */
export function usePrefetchModules(userId: string | undefined, roles: AppRole[]) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const mods = allowedModules(true, roles as Role[]).filter((m) => m.prefetch);

    const idle = (cb: () => void) => {
      const w = window as unknown as { requestIdleCallback?: (cb: () => void) => number };
      if (typeof w.requestIdleCallback === "function") w.requestIdleCallback(cb);
      else setTimeout(cb, 0);
    };
    idle(() => {
      Promise.allSettled(
        mods.map((m) => m.prefetch!({ qc, userId, roles: roles as Role[] }).catch(() => undefined)),
      );
    });
  }, [qc, userId, roles.join(",")]);
}
