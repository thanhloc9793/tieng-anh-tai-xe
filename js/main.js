// Boot, shared context and hash router.
import { openStore } from "./store.js";
import { loadIndex, loadAllWeeks } from "./content.js";
import { localDateKey } from "./progress.js";
import { mergeState } from "./sync.js";
import * as home from "./views/home.js";
import * as lesson from "./views/lesson.js";
import * as review from "./views/review.js";
import * as settings from "./views/settings.js";
import * as listen from "./views/listen.js";
import * as sounds from "./views/sounds.js";
import * as ear from "./views/ear.js";

export { h, STEPS } from "./ui.js";

const ctx = {
  store: null,
  state: null,
  async save() {
    // Another tab may have saved meanwhile: merge its progress in so we never overwrite it.
    const stored = await ctx.store.getState();
    Object.assign(ctx.state, mergeState(ctx.state, stored));
    await ctx.store.saveState(ctx.state);
  },
  touchToday() {
    const today = localDateKey(Date.now());
    if (!ctx.state.activity.includes(today)) ctx.state.activity.push(today);
  },
  addSpoken(seconds) {
    const today = localDateKey(Date.now());
    ctx.state.spoken[today] = (ctx.state.spoken[today] || 0) + seconds;
  },
  go(hash) {
    location.hash = hash;
  },
};

const routes = [
  [/^#\/lesson\/([\w-]+)$/, lesson],
  [/^#\/review$/, review],
  [/^#\/settings$/, settings],
  [/^#\/sounds(?:\/([^/]+))?$/, sounds],
  [/^#\/ear(?:\/([^/]+))?$/, ear],
  [/^#\/listen\/([\w-]+)$/, listen],
];

let cleanup = null;
async function route() {
  const root = document.getElementById("app");
  if (cleanup) cleanup();
  cleanup = null;
  root.replaceChildren();
  window.scrollTo(0, 0);
  for (const [re, view] of routes) {
    const m = location.hash.match(re);
    if (m) {
      cleanup = (await view.render(ctx, root, m[1])) || null;
      return;
    }
  }
  cleanup = (await home.render(ctx, root)) || null;
}

async function boot() {
  ctx.store = await openStore();
  ctx.state = await ctx.store.getState();
  await loadIndex();
  await loadAllWeeks();
  window.addEventListener("hashchange", route);
  await route();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}

boot();
