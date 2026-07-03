import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/hooks/use-auth";

/**
 * Précharge en tâche de fond les données des modules accessibles à l'utilisateur
 * dès que la session et les rôles sont connus. Cela évite les écrans vides et
 * réduit la latence perçue lors de la navigation.
 */
export function usePrefetchModules(userId: string | undefined, roles: AppRole[]) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const has = (r: AppRole) => roles.includes(r);
    const hasAny = (...rs: AppRole[]) => rs.some(has);
    const staleTime = 60_000;

    const tasks: Array<() => Promise<unknown>> = [];

    // Données universelles pour tout utilisateur connecté
    tasks.push(() =>
      qc.prefetchQuery({
        queryKey: ["notifs", userId],
        staleTime,
        queryFn: async () => {
          const { data } = await supabase
            .from("notifications").select("*")
            .eq("user_id", userId).order("created_at", { ascending: false }).limit(50);
          return data ?? [];
        },
      }),
    );
    tasks.push(() =>
      qc.prefetchQuery({
        queryKey: ["wallets", userId, "user"],
        staleTime,
        queryFn: async () => {
          const { data } = await supabase
            .from("wallets").select("*")
            .eq("owner_kind", "user").eq("owner_id", userId);
          return data ?? [];
        },
      }),
    );

    // Acheteurs
    if (hasAny("customer", "farmer", "transformer", "cooperative")) {
      tasks.push(() =>
        qc.prefetchQuery({
          queryKey: ["cart", userId],
          staleTime,
          queryFn: async () => {
            const { data } = await supabase
              .from("cart_items").select("*, listings(*)").eq("user_id", userId);
            return data ?? [];
          },
        }),
      );
      tasks.push(() =>
        qc.prefetchQuery({
          queryKey: ["orders", userId],
          staleTime,
          queryFn: async () => {
            const { data } = await supabase
              .from("orders").select("*").eq("buyer_id", userId)
              .order("created_at", { ascending: false }).limit(50);
            return data ?? [];
          },
        }),
      );
    }

    // Vendeurs
    if (hasAny("farmer", "transformer", "cooperative")) {
      tasks.push(() =>
        qc.prefetchQuery({
          queryKey: ["my-listings", userId],
          staleTime,
          queryFn: async () => {
            const { data } = await supabase
              .from("listings").select("*").eq("seller_id", userId)
              .order("created_at", { ascending: false });
            return data ?? [];
          },
        }),
      );
    }

    // Formations & emplois : ouverts à la plupart des rôles
    tasks.push(() =>
      qc.prefetchQuery({
        queryKey: ["trainings"],
        staleTime,
        queryFn: async () => {
          const { data } = await supabase
            .from("training_modules").select("*").eq("is_published", true);
          return data ?? [];
        },
      }),
    );
    tasks.push(() =>
      qc.prefetchQuery({
        queryKey: ["jobs"],
        staleTime,
        queryFn: async () => {
          const { data } = await supabase
            .from("jobs").select("*").order("created_at", { ascending: false });
          return data ?? [];
        },
      }),
    );

    // Alertes climat
    if (hasAny("admin", "farmer", "transformer", "transporter", "cooperative")) {
      tasks.push(() =>
        qc.prefetchQuery({
          queryKey: ["alerts"],
          staleTime,
          queryFn: async () => {
            const { data } = await supabase
              .from("climate_alerts").select("*")
              .order("created_at", { ascending: false }).limit(50);
            return data ?? [];
          },
        }),
      );
    }

    // Transporteurs : agence + livraisons
    if (has("transporter") || has("admin")) {
      tasks.push(async () => {
        await qc.prefetchQuery({
          queryKey: ["my-agency", userId],
          staleTime,
          queryFn: async () => {
            const { data } = await supabase
              .from("delivery_agencies").select("*").eq("owner_id", userId).maybeSingle();
            return data;
          },
        });
      });
    }

    // Coopératives : réseau visible
    if (hasAny("cooperative", "farmer", "admin")) {
      tasks.push(() =>
        qc.prefetchQuery({
          queryKey: ["coops"],
          staleTime,
          queryFn: async () => {
            const { data } = await supabase
              .from("cooperatives").select("*").order("created_at", { ascending: false });
            return data ?? [];
          },
        }),
      );
    }

    // Lancer en parallèle, sans bloquer, et ignorer les erreurs individuelles
    const idle = (cb: () => void) => {
      const w = window as unknown as { requestIdleCallback?: (cb: () => void) => number };
      if (typeof w.requestIdleCallback === "function") w.requestIdleCallback(cb);
      else setTimeout(cb, 0);
    };
    idle(() => {
      Promise.allSettled(tasks.map((t) => t().catch(() => undefined)));
    });
  }, [qc, userId, roles.join(",")]);
}
