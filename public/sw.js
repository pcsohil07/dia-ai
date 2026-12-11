/* DIA 2.0 shell only. Never cache conversations, events or runtime product/inventory endpoints. */
const CACHE = "dia-shell-v11";
const SHELL = [
  "/",
  "/index.html",
  "/upgrade.css",
  "/premium.css",
  "/core.js",
  "/cart.js",
  "/catalog.js",
  "/legacy.js",
  "/app.js",
  "/theme.js",
  "/mic.js",
  "/voice.js",
  "/wave.js",
  "/shade.js",
  "/pwa.js",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
  "/favicon-32.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("dia-") && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request,
    u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin || !SHELL.includes(u.pathname)) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/index.html"))),
  );
});
