// Paisa service worker: app shell works offline.
// - hashed /assets/* files: cache-first (immutable)
// - index.html + config.json: network-first with cache fallback
// - everything else (Supabase API etc.): untouched — the app's own offline
//   queue handles data writes.
const CACHE = "paisa-v3"; // bumped: network-first now times out to cache
const NETWORK_TIMEOUT = 2500;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch Supabase calls

  if (url.pathname.includes("/assets/") || url.pathname.includes("/icons/")) {
    // immutable hashed assets: cache-first
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          })
      )
    );
    return;
  }

  // shell + config: network-first; fall back to cache when offline or when the
  // network hasn't answered within NETWORK_TIMEOUT (the fetch still refreshes the cache)
  const network = fetch(req).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
    return res;
  });
  const cached = () => caches.match(req).then((hit) => hit || caches.match("./index.html"));
  e.respondWith(
    caches.match(req).then((hit) =>
      hit
        ? Promise.race([
            network,
            new Promise((resolve) => setTimeout(() => resolve(hit), NETWORK_TIMEOUT)),
          ]).catch(() => hit)
        : network.catch(cached)
    )
  );
  e.waitUntil(network.catch(() => {}));
});
