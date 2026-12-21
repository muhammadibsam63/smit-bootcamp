/* SMIT BOOTCAMP service worker.
   Only public static assets and the offline page are cached.
   Never cache /api, dashboards, notifications or uploaded files. */
const CACHE = "smit-static-v5";
const PRIVATE = ["/api/", "/hr", "/staff", "/mentor", "/student", "/notifications", "/uploads/", "/login", "/apply"];
const PRECACHE = ["/offline", "/icons/app-icon-v3-192.png", "/icons/app-icon-v3-512.png", "/icons/app-icon-v3-maskable-192.png", "/icons/app-icon-v3-maskable-512.png", "/icons/favicon-32x32.png?v=3", "/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("smit-static-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

function isPrivate(url) {
  return PRIVATE.some((p) => url.pathname === p.replace(/\/$/, "") || url.pathname.startsWith(p));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (isPrivate(url)) return; // Network only: private data stays out of cache.

  // Navigations: try the network first (never cache HTML pages), show offline page if offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => caches.match("/offline").then((res) => res || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } })))
    );
    return;
  }

  // Branding/manifest: network-first so icon updates reach installed apps; cache is offline fallback only.
  const isBranding = url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest" || url.pathname === "/favicon.ico" || url.pathname === "/favicon.svg" || url.pathname === "/apple-touch-icon.png";
  if (isBranding) {
    event.respondWith(fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined); }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  // Hashed build assets only: cache-first with background refresh.
  if (!url.pathname.startsWith("/_next/static/")) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined); }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
