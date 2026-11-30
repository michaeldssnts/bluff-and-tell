const CACHE = "bluff-and-tell-v43";
const ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/site-chrome.js",
  "/certificate.js",
  "/photo-tools.js",
  "/reveal-effects.js",
  "/audio-format.js",
  "/jingle-recorder.js",
  "/invite-qr.js",
  "/vendor/qrcode.js",
  "/game-options.js",
  "/pack-updates.js",
  "/updates",
  "/packs",
  "/share-card.js",
  "/icon.svg",
  "/manifest.webmanifest",
];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin")
  )
    return;
  e.respondWith(
    fetch(e.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(e.request)
          .then(
            (cached) =>
              cached ??
              (e.request.mode === "navigate"
                ? caches.match("/")
                : Response.error()),
          ),
      ),
  );
});
