/* Gadgethobe service worker — shell only.
   HTML: network-first (prices/stock always fresh online); offline -> /offline.html.
   Static assets: cache-first (URLs are versioned, e.g. style.css?v=20261223f).
   API / cross-origin: never cached. */
const CACHE = "gadgethobe-shell-v20261223m";
const SHELL = [
  "/offline",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/logo.svg",
  "/placeholder.svg",
  "/icon-192.svg",
  "/icon-512.svg",
  "/style.css?v=20261223f",
  "/ui-enhancements.js?v=20261223f"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match("/offline")));
    return;
  }
  const isStatic = /\.(?:css|js|svg|png|jpg|jpeg|webp|ico|webmanifest|woff2?)$/.test(url.pathname);
  if (!isStatic) return;
  // ERP/Admin/permission code: network-first so access changes apply at once.
  if (/\/(erp|admin|team-access)\.js$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }))
  );
});
