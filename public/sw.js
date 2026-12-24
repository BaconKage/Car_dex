/* Keeps the app and the car detector on the phone, so it opens with no signal. */
const CACHE = "cardex-1";
const KEEP = /^\/(_next\/static|models|mediapipe)\//;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add("/")).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (request.mode === "navigate") {
    // Always the newest version when there's a connection.
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(request);
        if (res.ok && url.pathname === "/") {
          e.waitUntil(cache.put("/", res.clone()).then(() => tidy(cache)));
        }
        return res;
      } catch {
        return (await cache.match("/")) ?? Response.error();
      }
    })());
  } else if (KEEP.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.ok) e.waitUntil(cache.put(request, res.clone()));
      return res;
    })());
  }
});

/** Old builds leave files behind. Drop the oldest once there are too many. */
async function tidy(cache) {
  const built = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith("/_next/static/"));
  for (const r of built.slice(0, Math.max(0, built.length - 120))) await cache.delete(r);
}
