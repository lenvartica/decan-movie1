/* Decan Movies service worker: offline shell + cached images/API */
const V = "decan-v5";
const SHELL = ["./", "index.html", "privacy.html", "404.html", "assets/style.css", "assets/extra.css", "assets/app.js", "assets/config.js", "assets/page.js", "assets/icon.svg", "assets/icon-192.png", "assets/icon-512.png", "assets/apple-touch-icon.png", "assets/favicon-32.png", "manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.endsWith(".apk")) return; // never cache the app download

  // TMDB images: cache first
  if (url.hostname === "image.tmdb.org") {
    e.respondWith(caches.open(V).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type === "opaque") c.put(req, res.clone()); return res; } catch { return hit || Response.error(); }
    }));
    return;
  }
  // API: network first, fall back to cache
  if (url.pathname.startsWith("/3/")) {
    e.respondWith(fetch(req).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(req, cp)); } return res; }).catch(() => caches.match(req)));
    return;
  }
  // Same-origin shell: network first so updates show, cache fallback
  if (url.origin === location.origin) {
    e.respondWith(fetch(req, { cache: "no-cache" }).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(req, cp)); } return res; }).catch(() =>
      caches.match(req).then((r) => r || (req.mode === "navigate" ? caches.match("index.html") : Response.error()))
    ));
  }
});
