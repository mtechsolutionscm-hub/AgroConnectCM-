// Service worker de notifications AgroConnect.
// Rôle:
//   1) Afficher les notifications système via registration.showNotification()
//      appelées depuis l'onglet (fonctionne même onglet en arrière-plan).
//   2) Recevoir les évènements Web Push si un serveur VAPID est configuré.
//   3) Gérer les clics pour focaliser/ouvrir l'onglet sur le lien fourni.
// Ce SW ne cache PAS l'app shell — c'est un worker de messagerie uniquement.

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Notification push (Web Push VAPID). Payload attendu: { title, body, link, tag }
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "AgroConnect", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "AgroConnect";
  const options = {
    body: data.body || "",
    icon: "/favicon.png",
    badge: "/favicon.png",
    tag: data.tag || data.link || title,
    data: { link: data.link || "/" },
    requireInteraction: false,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// Clic sur notification: focus onglet existant ou ouvre un nouveau.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || "/";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        try {
          const u = new URL(client.url);
          if (u.origin === self.location.origin) {
            await client.focus();
            if ("navigate" in client) {
              try { await client.navigate(link); } catch { /* ignore */ }
            }
            return;
          }
        } catch { /* ignore */ }
      }
      await self.clients.openWindow(link);
    })(),
  );
});

// Permet à l'app d'envoyer un message au SW pour afficher une notification
// depuis l'onglet actif (utile quand Notification.permission = granted).
self.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || msg.type !== "notify") return;
  self.registration.showNotification(msg.title || "AgroConnect", {
    body: msg.body || "",
    icon: "/favicon.png",
    badge: "/favicon.png",
    tag: msg.tag || msg.link || msg.title,
    data: { link: msg.link || "/" },
  });
});
