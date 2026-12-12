// Service worker for Đường bản xứ: precache app shell and network-first course data.
const CACHE = "native-shell-2e0187b6a4";
const DATA_CACHE = "native-data";
const SHELL = [
  "./",
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "js/main.js",
  "js/ui.js",
  "js/state.js",
  "js/store.js",
  "js/plan.js",
  "js/timer.js",
  "js/sources.js",
  "js/cards.js",
  "js/exam.js",
  "js/azure.js",
  "js/pron.js",
  "js/words.js",
  "js/qa.js",
  "js/stagedata.js",
  "js/phonics.js",
  "js/queue.js",
  "js/book5.js",
  "js/views/today.js",
  "js/views/settings.js",
  "../js/srs.js",
  "../js/recorder.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith("native-shell-") && k !== CACHE)
          .map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req) {
  try {
    const res = await fetch(req, { cache: "no-cache" });
    if (res && res.ok) {
      const cache = await caches.open(DATA_CACHE);
      await cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    const hit = await (await caches.open(DATA_CACHE)).match(req);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  if (hit) return hit;
  return fetch(req);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes("/native/data/")) {
    e.respondWith(networkFirst(req));
    return;
  }
  e.respondWith(cacheFirst(req));
});
