import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { MapPin, Navigation } from "lucide-react";

type Pos = { lat: number; lng: number; updated_at: string; accuracy_m: number | null };

// Fix default marker icons for bundlers
const truckIcon = L.divIcon({
  className: "",
  html: `<div style="background:hsl(var(--primary));color:hsl(var(--primary-foreground));border-radius:9999px;padding:8px;box-shadow:0 4px 12px rgba(0,0,0,.25);display:grid;place-items:center;width:36px;height:36px;font-size:18px">🚚</div>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

export function LiveDeliveryMap({ orderId }: { orderId: string }) {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [pos, setPos] = useState<Pos | null>(null);

  // Initial fetch
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.from("delivery_locations")
        .select("lat,lng,updated_at,accuracy_m").eq("order_id", orderId).maybeSingle();
      if (alive && data) setPos(data as Pos);
    })();
    return () => { alive = false; };
  }, [orderId]);

  // Realtime updates
  useEffect(() => {
    const channel = supabase.channel(`dl-${orderId}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "delivery_locations", filter: `order_id=eq.${orderId}` },
        (payload) => {
          const row = (payload.new ?? payload.old) as Pos;
          if (row?.lat && row?.lng) setPos(row);
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orderId]);

  // Map lifecycle
  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    const m = L.map(mapEl.current, { zoomControl: true }).setView([3.848, 11.502], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{y}/{x}.png", {
      attribution: "© OpenStreetMap", maxZoom: 19,
    }).addTo(m);
    mapRef.current = m;
    return () => { m.remove(); mapRef.current = null; markerRef.current = null; };
  }, []);

  // Marker follow
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !pos) return;
    const latlng: L.LatLngExpression = [pos.lat, pos.lng];
    if (!markerRef.current) {
      markerRef.current = L.marker(latlng, { icon: truckIcon }).addTo(m);
      m.setView(latlng, 15);
    } else {
      markerRef.current.setLatLng(latlng);
      m.panTo(latlng);
    }
  }, [pos]);

  if (!pos) {
    return (
      <Card className="p-5 text-center text-sm text-muted-foreground">
        <MapPin className="mx-auto mb-2 h-6 w-6 opacity-60" />
        En attente du démarrage de la livraison…
      </Card>
    );
  }

  const gmapUrl = `https://www.google.com/maps?q=${pos.lat},${pos.lng}`;
  const ago = Math.max(0, Math.round((Date.now() - new Date(pos.updated_at).getTime()) / 1000));

  return (
    <Card className="overflow-hidden">
      <div ref={mapEl} className="h-72 w-full" />
      <div className="flex items-center justify-between border-t p-3 text-xs">
        <span className="flex items-center gap-1 text-muted-foreground">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
          Mis à jour il y a {ago}s{pos.accuracy_m ? ` · ±${Math.round(pos.accuracy_m)}m` : ""}
        </span>
        <a href={gmapUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-medium text-primary hover:underline">
          <Navigation className="h-3 w-3" />Ouvrir dans Google Maps
        </a>
      </div>
    </Card>
  );
}
