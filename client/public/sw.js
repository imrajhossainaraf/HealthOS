/* HealthORE service worker — PWA lifecycle + Web Push notifications even
   when the site or installed PWA is closed. The browser's push service wakes
   this worker on every incoming push message. */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data && event.data.text ? event.data.text() : "" };
  }

  const title = data.title || "HealthORE Alert";
  const urgent = Boolean(data.urgent);
  const tag =
    typeof data.tag === "string" && data.tag.trim()
      ? data.tag.trim()
      : `healthos-${Date.now()}`;

  const options = {
    body: data.body || "",
    icon: "/images/icon-192.png",
    badge: "/images/icon-192.png",
    tag,
    renotify: true,
    requireInteraction: urgent,
    silent: false,
    vibrate: urgent ? [300, 120, 300, 120, 300, 120, 300] : [180, 90, 180],
    data: { url: data.url || "/family", urgent },
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      // Only sound the loud emergency siren in open tabs for urgent alerts
      // (SOS, Need Help, High-Risk Vital, Urgent Blood).
      if (urgent) {
        const clients = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        for (const client of clients) {
          client.postMessage({ type: "healthos:push-siren", data });
        }
      }
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || "/family";
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url && client.url.startsWith(self.location.origin) && "focus" in client) {
          if ("navigate" in client) {
            return client.navigate(targetUrl).then((c) => (c ? c.focus() : client.focus())).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        client.postMessage({ type: "healthos:push-resubscribe" });
      }
    })
  );
});
