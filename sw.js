// Service worker: app shell precache, per-week media caches (filled by offline.js),
// network-first for content/index.json and week manifests so content fixes reach installed copies.
importScripts("sw-strategy.js");

const CACHE_SHELL = "shell-ebaf213f04"; // tools/deploy-pages.sh replaces this with a hash of the shell files on deploy
const SHELL = [
  "./", "index.html", "styles.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "sw-strategy.js",
  "js/main.js", "js/ui.js", "js/store.js", "js/content.js", "js/offline.js", "js/srs.js", "js/progress.js",
  "js/sync.js", "js/text.js", "js/recorder.js", "js/speech.js", "js/mouth.js", "js/feedback.js",
  "js/views/home.js", "js/views/lesson.js", "js/views/review.js", "js/views/settings.js", "js/views/listen.js", "js/views/sounds.js", "js/views/feedback-ui.js", "js/views/ear.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const shell = await caches.open(CACHE_SHELL);
    await shell.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })));
    try {
      const res = await fetch("content/index.json", { cache: "reload" });
      if (shouldCache(res)) await (await caches.open("content-index")).put(cacheKey(new URL(res.url)), res);
    } catch {
      /* offline install: keep the old index */
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("shell-") && k !== CACHE_SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function cacheKey(url) {
  // Cache by path only (drops ?probe=…), so offline lookups match.
  return new URL(url.pathname, url.origin).href;
}

async function networkFirst(req, cacheName) {
  const url = new URL(req.url);
  try {
    const res = await fetch(req, { cache: "no-cache" });
    // Week manifests are refreshed only for weeks the learner downloaded; the index always.
    if (shouldCache(res) && (cacheName === "content-index" || (await caches.has(cacheName)))) {
      await (await caches.open(cacheName)).put(cacheKey(url), res.clone());
    }
    return res;
  } catch (err) {
    const hit = await (await caches.open(cacheName)).match(cacheKey(url));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req, cacheName, store = false) {
  if (cacheName && (await caches.has(cacheName))) {
    const hit = await (await caches.open(cacheName)).match(req, { ignoreSearch: true });
    if (hit) return hit;
  }
  const any = await caches.match(req, { ignoreSearch: true });
  if (any) return any;
  if (!store) return fetch(req);
  // Fetch the whole file (no Range header) so a complete 200 response gets cached.
  const res = await fetch(new URL(req.url).pathname);
  if (res.status === 200) await (await caches.open(cacheName)).put(cacheKey(new URL(req.url)), res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const s = strategyFor(url.pathname);
  // Range requests (video/audio seeking) get the full cached body; Chrome plays it.
  e.respondWith(s.kind === "network-first" ? networkFirst(req, s.cache) : cacheFirst(req, s.cache, s.store));
});
