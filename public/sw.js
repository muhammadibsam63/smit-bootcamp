/* SMIT BOOTCAMP service worker.
   Only public static assets and the offline page are cached.
   Never cache /api, dashboards, notifications or uploaded files. */
const CACHE = "smit-static-v3";
const PRIVATE = ["/api/", "/hr", "/staff", "/mentor", "/student", "/notifications", "/uploads/", "/login", "/apply"];
const PRECACHE = ["/offline", "/manifest.webmanifest", "/favicon.ico", "/favicon.svg", "/icons/icon-32x32.png", "/icons/icon-192x192.png", "/icons/icon-512x512.png", "/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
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

  // Static assets only: cache-first with background refresh.
  const isStatic = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest";
  if (!isStatic) return;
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
