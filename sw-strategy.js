// Pure routing rules for sw.js (loaded with importScripts; also run in node tests).
function strategyFor(pathname) {
  if (/\/content\/index\.json$/.test(pathname)) return { kind: "network-first", cache: "content-index" };
  const week = pathname.match(/\/content\/w(\d\d)\/(.*)$/);
  if (week) {
    const cache = `week-${week[1]}`;
    return week[2] === "manifest.json" ? { kind: "network-first", cache } : { kind: "cache-first", cache };
  }
  // Mouth-card word audio: cached the first time it is played, so it works offline afterwards.
  if (/\/sounds\/[^/]+\.mp3$/.test(pathname)) return { kind: "cache-first", cache: "sounds", store: true };
  return { kind: "cache-first", cache: null };
}

function shouldCache(res) {
  return Boolean(res && res.ok);
}
