import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { MapPin, Navigation, Layers } from "lucide-react";

type Pos = { lat: number; lng: number; updated_at: string; accuracy_m: number | null };

const truckIcon = L.divIcon({
  className: "",
  html: `<div style="background:hsl(var(--primary));color:hsl(var(--primary-foreground));border-radius:9999px;padding:8px;box-shadow:0 4px 12px rgba(0,0,0,.35);display:grid;place-items:center;width:36px;height:36px;font-size:18px;border:2px solid white">🚚</div>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

export function LiveDeliveryMap({
  orderId,
  height = "h-72",
  defaultView = "satellite",
  compact = false,
}: {
  orderId: string;
  height?: string;
  defaultView?: "satellite" | "street";
  compact?: boolean;
}) {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const layersRef = useRef<{ sat: L.TileLayer; street: L.TileLayer; labels: L.TileLayer } | null>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const [view, setView] = useState<"satellite" | "street">(defaultView);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.from("delivery_locations")
        .select("lat,lng,updated_at,accuracy_m").eq("order_id", orderId).maybeSingle();
      if (alive && data) setPos(data as Pos);
    })();
    return () => { alive = false; };
  }, [orderId]);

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

  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    const m = L.map(mapEl.current, { zoomControl: !compact, attributionControl: !compact })
      .setView([3.848, 11.502], 12);

    const sat = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles © Esri, Maxar, Earthstar Geographics", maxZoom: 19 }
    );
    const labels = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, opacity: 0.9 }
    );
    const street = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{y}/{x}.png", {
      attribution: "© OpenStreetMap", maxZoom: 19,
    });

    if (defaultView === "satellite") { sat.addTo(m); labels.addTo(m); }
    else { street.addTo(m); }

    layersRef.current = { sat, street, labels };
    mapRef.current = m;
    return () => { m.remove(); mapRef.current = null; markerRef.current = null; layersRef.current = null; };
  }, [compact, defaultView]);

  useEffect(() => {
    const m = mapRef.current; const l = layersRef.current;
    if (!m || !l) return;
    if (view === "satellite") {
      if (m.hasLayer(l.street)) m.removeLayer(l.street);
      if (!m.hasLayer(l.sat)) l.sat.addTo(m);
      if (!m.hasLayer(l.labels)) l.labels.addTo(m);
    } else {
      if (m.hasLayer(l.sat)) m.removeLayer(l.sat);
      if (m.hasLayer(l.labels)) m.removeLayer(l.labels);
      if (!m.hasLayer(l.street)) l.street.addTo(m);
    }
  }, [view]);

  useEffect(() => {
    const m = mapRef.current;
    if (!m || !pos) return;
    const latlng: L.LatLngExpression = [pos.lat, pos.lng];
    if (!markerRef.current) {
      markerRef.current = L.marker(latlng, { icon: truckIcon }).addTo(m);
      m.setView(latlng, compact ? 14 : 16);
    } else {
      markerRef.current.setLatLng(latlng);
      m.panTo(latlng);
    }
  }, [pos, compact]);

  if (!pos) {
    return (
      <Card className={`grid place-items-center p-5 text-center text-sm text-muted-foreground ${compact ? "min-h-[8rem]" : ""}`}>
        <MapPin className="mx-auto mb-2 h-6 w-6 opacity-60" />
        En attente du démarrage de la livraison…
      </Card>
    );
  }

  const gmapUrl = `https://www.google.com/maps?q=${pos.lat},${pos.lng}`;
  const ago = Math.max(0, Math.round((Date.now() - new Date(pos.updated_at).getTime()) / 1000));

  return (
    <Card className="overflow-hidden">
      <div className="relative">
        <div ref={mapEl} className={`${height} w-full`} />
        <button
          type="button"
          onClick={() => setView((v) => (v === "satellite" ? "street" : "satellite"))}
          className="absolute right-2 top-2 z-[400] flex items-center gap-1 rounded-full bg-background/90 px-3 py-1.5 text-xs font-semibold shadow-lift backdrop-blur hover:bg-background"
        >
          <Layers className="h-3.5 w-3.5" />
          {view === "satellite" ? "Plan" : "Satellite"}
        </button>
      </div>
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
