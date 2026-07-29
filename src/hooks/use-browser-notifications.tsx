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
const SW_URL = "/notif-sw.js";
const AUDIO_URL =
  "https://cdn.jsdelivr.net/gh/naptha/tesseract.js@master/tests/assets/notification.mp3";

function isPreviewHost(): boolean {
  if (typeof window === "undefined") return true;
  const h = window.location.hostname;
  if (window.self !== window.top) return true;
  return (
    h.startsWith("id-preview--") ||
    h.startsWith("preview--") ||
    h === "lovableproject.com" ||
    h.endsWith(".lovableproject.com") ||
    h === "lovableproject-dev.com" ||
    h.endsWith(".lovableproject-dev.com") ||
    h === "beta.lovable.dev" ||
    h.endsWith(".beta.lovable.dev")
  );
}

let swReg: ServiceWorkerRegistration | null = null;
async function ensureNotifSW(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  if (isPreviewHost()) return null;
  if (swReg) return swReg;
  try {
    swReg = await navigator.serviceWorker.register(SW_URL, { scope: "/" });
    return swReg;
  } catch {
    return null;
  }
}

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

  const opts: NotificationOptions = {
    body,
    icon: "/favicon.png",
    badge: "/favicon.png",
    tag: link ?? title,
    data: { link: link ?? "/" },
    requireInteraction: false,
  };

  (async () => {
    // Prefer SW.showNotification (persistent, survives tab background).
    const reg = await ensureNotifSW();
    if (reg && (reg.active || reg.waiting || reg.installing)) {
      try {
        await reg.showNotification(title, opts);
        return;
      } catch {
        /* fallback below */
      }
    }
    try {
      const n = new Notification(title, opts);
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
  })();
}

async function subscribeWebPush(userId: string) {
  try {
    const { VAPID_PUBLIC_KEY, urlBase64ToUint8Array } = await import("@/lib/webpush-config");
    const reg = await ensureNotifSW();
    if (!reg || !("pushManager" in reg)) return;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as unknown as BufferSource,
      });
    }
    const json = sub.toJSON();
    const endpoint = json.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!endpoint || !p256dh || !auth) return;
    await supabase
      .from("push_subscriptions" as never)
      .upsert(
        { user_id: userId, endpoint, p256dh, auth, user_agent: navigator.userAgent, last_seen_at: new Date().toISOString() } as never,
        { onConflict: "endpoint" },
      );
  } catch { /* ignore — push may be unavailable */ }
}

export function useBrowserNotifications() {
  const { user } = useAuth();
  const uid = user?.id;
  const askedRef = useRef(false);

  // 1) Permission + enregistrement du service worker + abonnement Web Push
  useEffect(() => {
    if (!uid || typeof window === "undefined" || !("Notification" in window)) return;
    if (askedRef.current) return;
    askedRef.current = true;
    const trySubscribe = async () => {
      await ensureNotifSW();
      if (Notification.permission === "granted") void subscribeWebPush(uid);
    };
    void trySubscribe();
    if (Notification.permission === "default" && !localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, "1");
      Notification.requestPermission()
        .then((p) => {
          if (p === "granted") {
            void ensureNotifSW().then(() => subscribeWebPush(uid));
          }
        })
        .catch(() => {});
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
