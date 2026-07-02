import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

/**
 * When enabled, pushes the agent's GPS position to delivery_locations
 * every ~15s for the given order. Cleans up on disable/unmount.
 */
export function useAgentTracker(orderId: string | null, enabled: boolean) {
  const { user } = useAuth();
  const watchId = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPos = useRef<GeolocationPosition | null>(null);
  const [status, setStatus] = useState<"idle" | "starting" | "live" | "error">("idle");

  useEffect(() => {
    if (!enabled || !orderId || !user) {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      if (timerRef.current) clearInterval(timerRef.current);
      watchId.current = null; timerRef.current = null;
      setStatus("idle");
      return;
    }
    if (!("geolocation" in navigator)) {
      toast.error("Géolocalisation non disponible sur cet appareil");
      setStatus("error"); return;
    }

    setStatus("starting");
    watchId.current = navigator.geolocation.watchPosition(
      (p) => { lastPos.current = p; setStatus("live"); },
      (e) => { toast.error(`Position refusée : ${e.message}`); setStatus("error"); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );

    const push = async () => {
      const p = lastPos.current; if (!p) return;
      const { error } = await supabase.from("delivery_locations").upsert({
        order_id: orderId,
        agent_id: user.id,
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        accuracy_m: p.coords.accuracy,
        updated_at: new Date().toISOString(),
      });
      if (error) console.warn("tracker upsert", error.message);
    };
    push();
    timerRef.current = setInterval(push, 15000);

    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      if (timerRef.current) clearInterval(timerRef.current);
      watchId.current = null; timerRef.current = null;
    };
  }, [enabled, orderId, user]);

  return status;
}
