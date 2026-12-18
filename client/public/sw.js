/* HealthORE service worker — PWA lifecycle, true offline Emergency QR Health Card
   fallback + offline playbooks/scanner caching, and Web Push notifications even when
   the site or installed PWA is closed. */

const OFFLINE_CACHE = "healthore-offline-v4";
const PRECACHE_PAGES = [
  "/offline-card",
  "/u/offline",
  "/scan",
  "/first-aid",
  "/noakhali-hospitals",
];
const STATIC_PRECACHES = [
  "/manifest.json",
  "/images/icon-192.png",
  "/fonts/schibsted-grotesk-latin.woff2",
];

function discoverHtmlAssets(html) {
  const found = new Set();
  if (!html || typeof html !== "string") return found;
  const attrRe = /(?:href|src)=["'](\/(?:_next\/static|fonts)\/[^"'#?]+(?:\?[^"']*)?)["']/g;
  let match;
  while ((match = attrRe.exec(html)) !== null) {
    found.add(match[1]);
  }
  return found;
}

async function fetchWithTimeout(request, timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function precacheOfflineBundle() {
  const cache = await caches.open(OFFLINE_CACHE);
  const discoveredAssets = new Set(STATIC_PRECACHES);

  await Promise.allSettled(
    PRECACHE_PAGES.map(async (pagePath) => {
      try {
        const res = await fetch(pagePath, { cache: "reload" });
        if (!res || !res.ok) return;
        const clone = res.clone();
        await cache.put(pagePath, res);
        const html = await clone.text();
        for (const assetUrl of discoverHtmlAssets(html)) {
          discoveredAssets.add(assetUrl);
        }
      } catch {
        /* ignore individual page precache errors so SW still activates */
      }
    })
  );

  await Promise.allSettled(
    [...discoveredAssets].map(async (assetUrl) => {
      try {
        const res = await fetch(assetUrl);
        if (res && res.ok) {
          await cache.put(assetUrl, res);
        }
      } catch {
        /* ignore missing optional static asset */
      }
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    precacheOfflineBundle()
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("healthore-offline-") && k !== OFFLINE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // 1. Immutable / static Next.js chunks, fonts, and icons -> Cache-First
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/images/")
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(OFFLINE_CACHE).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // 2. App Router RSC transitions for precached offline routes -> Network-First with cache fallback
  if (req.headers.get("RSC") === "1" && PRECACHE_PAGES.includes(url.pathname)) {
    event.respondWith(
      fetchWithTimeout(req, 3000)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(OFFLINE_CACHE).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  if (req.mode !== "navigate") return;

  // 3a. Family/Static Offline Health Card route (`/u/offline`)
  if (url.pathname === "/u/offline") {
    event.respondWith(
      fetchWithTimeout(req, 3500)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(OFFLINE_CACHE).then((c) => c.put("/u/offline", clone)).catch(() => {});
            return res;
          }
          if (res && res.status >= 500) {
            return (
              caches.match("/u/offline") ||
              caches.match("/offline-card") ||
              res
            );
          }
          return res;
        })
        .catch(async () => (await caches.match("/u/offline")) || (await caches.match("/offline-card")))
    );
    return;
  }

  // 3b. Any Smart Hybrid Health Card URL (`/u/<token>#h=...`)
  //     Online returns live SSR (including real 404/403 revocation); offline or 5xx serves `/offline-card` while preserving `#h=`.
  if (url.pathname.startsWith("/u/")) {
    event.respondWith(
      fetchWithTimeout(req, 3500)
        .then(async (res) => {
          if (res && res.status >= 500) {
            const fallback = await caches.match("/offline-card");
            if (fallback) return fallback;
          }
          return res;
        })
        .catch(() => caches.match("/offline-card"))
    );
    return;
  }

  // 3c. Offline Scanner, Offline Card Shell & Offline First Aid Playbooks
  if (PRECACHE_PAGES.includes(url.pathname)) {
    event.respondWith(
      fetchWithTimeout(req, 3500)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(OFFLINE_CACHE).then((c) => c.put(url.pathname, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(url.pathname))
    );
  }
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
