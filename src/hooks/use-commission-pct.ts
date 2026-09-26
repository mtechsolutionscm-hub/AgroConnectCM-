import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Taux de commission plateforme configuré par l'admin (platform_settings). */
export function useCommissionPct() {
  const { data } = useQuery({
    queryKey: ["platform-commission-pct"],
    queryFn: async () => {
      const { data } = await supabase
        .from("platform_settings")
        .select("platform_commission_pct")
        .eq("id", true)
        .single();
      return Number(data?.platform_commission_pct ?? 7);
    },
    staleTime: 60_000,
  });
  return data;
}
