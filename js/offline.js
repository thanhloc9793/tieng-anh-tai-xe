// Per-week media caching for offline use (cache name week-NN; sw.js serves from it).
import { loadWeek } from "./content.js";

const pad = (n) => String(n).padStart(2, "0");
const name = (week) => `week-${pad(week)}`;
const abs = (u) => new URL(u, location.href).href;

export async function weekCached(week) {
  if (!("caches" in window)) return false;
  if (!(await caches.has(name(week)))) return false;
  const man = await loadWeek(week);
  if (!man) return false;
  const cache = await caches.open(name(week));
  const have = new Set((await cache.keys()).map((r) => r.url));
  return man.files.every((u) => have.has(abs(u)));
}

// Always re-fetches the manifest and index, fetches missing media, and drops files no longer listed.
export async function downloadWeek(week, onProgress = () => {}) {
  const manifestUrl = `content/w${pad(week)}/manifest.json`;
  const res = await fetch(manifestUrl, { cache: "no-cache" });
  if (!res.ok) throw new Error(`fetch ${manifestUrl} ${res.status}`);
  const man = await res.clone().json();
  const cache = await caches.open(name(week));
  await cache.put(abs(manifestUrl), res);
  try {
    const idx = await fetch("content/index.json", { cache: "no-cache" });
    if (idx.ok) await (await caches.open("content-index")).put(abs("content/index.json"), idx);
  } catch {
    /* index refresh is best effort */
  }
  let done = 0;
  for (const url of man.files) {
    if (!(await cache.match(abs(url)))) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`fetch ${url} ${r.status}`);
      await cache.put(abs(url), r);
    }
    onProgress(++done, man.files.length);
  }
  const keep = new Set([abs(manifestUrl), ...man.files.map(abs)]);
  for (const req of await cache.keys()) if (!keep.has(req.url)) await cache.delete(req);
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}

// True when the week's manifest can be fetched now (network or cache). Used when navigator.onLine lies.
export async function weekReachable(week) {
  try {
    const r = await fetch(`content/w${pad(week)}/manifest.json?probe=${Date.now()}`, { cache: "no-store" });
    return r.ok;
  } catch {
    return false;
  }
}
