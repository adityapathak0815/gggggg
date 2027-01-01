const CACHE_NAME = "grover-clinic-v11";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/about.html",
  "/services.html",
  "/smile-stories.html",
  "/dental-tourism.html",
  "/contact.html",
  "/blog.html",
  "/styles.css",
  "/cursor-fx.css",
  "/app.js",
  "/cursor-fx.js",
  "/favicon.svg",
  "/manifest.json",
  "/assets/gallery/clinic-1.jpg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && event.request.url.startsWith(self.location.origin)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
