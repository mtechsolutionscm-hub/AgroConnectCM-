import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

/**
 * Notifications navigateur agressives.
 * - Demande la permission dès que l'utilisateur est connecté (une seule fois).
 * - Écoute realtime `notifications` (nouvelles alertes commande / rôle / coop)
 * - Écoute `orders` (nouvelles ventes pour le vendeur)
 * - Écoute `listings` (nouveaux produits sur le marché) pour acheteurs
 * Affiche à la fois un toast Sonner et une notification système (avec son).
 */
const STORAGE_KEY = "notif-perm-asked-v1";
const AUDIO_URL =
  "https://cdn.jsdelivr.net/gh/naptha/tesseract.js@master/tests/assets/notification.mp3";

function ping() {
  try {
    const a = new Audio(AUDIO_URL);
    a.volume = 0.4;
    void a.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

function notify(title: string, body: string, link?: string) {
  toast.success(title, { description: body, duration: 8000 });
  ping();
  if (typeof window === "undefined") return;
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    const n = new Notification(title, {
      body,
      icon: "/favicon.png",
      badge: "/favicon.png",
      tag: link ?? title,
      requireInteraction: false,
    });
    if (link) {
      n.onclick = () => {
        window.focus();
        window.location.href = link;
        n.close();
      };
    }
  } catch {
    /* ignore */
  }
}

export function useBrowserNotifications() {
  const { user } = useAuth();
  const uid = user?.id;
  const askedRef = useRef(false);

  // 1) Demande de permission
  useEffect(() => {
    if (!uid || typeof window === "undefined" || !("Notification" in window)) return;
    if (askedRef.current) return;
    askedRef.current = true;
    if (Notification.permission === "default" && !localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, "1");
      Notification.requestPermission().catch(() => {});
    }
  }, [uid]);

  // 2) Abonnements realtime
  useEffect(() => {
    if (!uid) return;

    const chNotif = supabase
      .channel(`notif-user-${uid}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` },
        (payload) => {
          const n = payload.new as { title: string; body?: string | null; link?: string | null };
          notify(n.title, n.body ?? "", n.link ?? undefined);
        },
      )
      .subscribe();

    const chSales = supabase
      .channel(`sales-user-${uid}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders", filter: `seller_id=eq.${uid}` },
        (payload) => {
          const o = payload.new as { id: string; total_cfa: number };
          notify("Nouvelle vente 🛒", `Commande de ${o.total_cfa.toLocaleString("fr-FR")} FCFA`, `/orders/${o.id}`);
        },
      )
      .subscribe();

    const chListings = supabase
      .channel(`listings-global`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "listings", filter: `is_active=eq.true` },
        (payload) => {
          const l = payload.new as { id: string; title: string; seller_id: string };
          if (l.seller_id === uid) return; // ignorer ses propres produits
          notify("Nouveau produit sur le marché 🌾", l.title, `/listings/${l.id}`);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(chNotif);
      void supabase.removeChannel(chSales);
      void supabase.removeChannel(chListings);
    };
  }, [uid]);
}
