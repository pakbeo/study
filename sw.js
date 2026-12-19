const CACHE_NAME = "namfarm-cache-v6";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.webmanifest",
  "./js/tools.js",
  "./js/notes.js",
  "./js/quiz.js",
  "./js/flashcards.js",
  "./js/app.js",
  "./content/manifest.json"
];

function normalizeRequest(req) {
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    url.searchParams.delete("t");
    url.searchParams.delete("v");
    return new Request(url.toString(), { method: "GET" });
  }
  return req;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Network-first for same-origin files (always fresh when online, works offline once visited)
  if (url.origin === self.location.origin) {
    const cacheKey = normalizeRequest(req);
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(cacheKey))
    );
    return;
  }

  // Cache-first for CDN assets (KaTeX, Marked, Fonts)
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
    })
  );
});