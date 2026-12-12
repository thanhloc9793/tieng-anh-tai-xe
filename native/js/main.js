// Boot, course data loading, shared context, and dynamic hash router.
import { openStore } from "./store.js";
import { loadStageData, applyStageData } from "./stagedata.js";
import { h } from "./ui.js";

const ROUTES = {
  "": "today",
  "#": "today",
  "#/": "today",
  "#/listen": "listen",
  "#/sound": "sound",
  "#/sounds": "sound",
  "#/review": "review",
  "#/speak": "speak",
  "#/words": "words",
  "#/qa": "qa",
  "#/test2": "test2",
  "#/phonics": "phonics",
  "#/read": "read",
  "#/dictation": "dictation",
  "#/talk": "talk",
  "#/test3": "test3",
  "#/test4": "test4",
  "#/chapter": "chapter",
  "#/write5": "write5",
  "#/talk5": "talk5",
  "#/test5": "test5",
  "#/journal": "journal",
  "#/guide": "guide",
  "#/test": "test",
  "#/settings": "settings",
};

const ctx = {
  state: null,
  store: null,
  data: null,
  async save() {
    await ctx.store.saveState(ctx.state);
  },
  go(hash) {
    location.hash = hash;
  },
};

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`fetch-${res.status}:${path}`);
  return res.json();
}

async function loadData() {
  const [stages, soundsRaw, sequence, listening, embed, prosody, icons, mouth] = await Promise.all([
    fetchJson("data/stages.json"),
    fetchJson("data/s1/sounds.json"),
    fetchJson("data/s1/sequence.json"),
    fetchJson("data/s1/listening.json"),
    fetchJson("data/s1/listening_embed.json"),
    fetchJson("data/s1/prosody.json"),
    fetchJson("data/s1/media/icons.json"),
    fetchJson("data/s1/mouth.json"),
  ]);
  const sounds = Array.isArray(soundsRaw) ? soundsRaw : soundsRaw.sounds;
  return { stages, sounds, sequence, listening, embed, prosody, icons, mouth };
}

let cleanup = null;

async function route() {
  const root = document.getElementById("app");
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  root.replaceChildren();
  window.scrollTo(0, 0);

  const hash = location.hash || "#/";
  const viewName = ROUTES[hash] || "today";

  // A learner can move up a stage during this visit (exit test, dev switch): load that stage's files.
  if ((ctx.state.stage === 2 && !ctx.data.s2) || (ctx.state.stage === 3 && !ctx.data.s3) || (ctx.state.stage === 4 && !ctx.data.s4) || (ctx.state.stage === 5 && !ctx.data.s5)) {
    try {
      ctx.data = applyStageData(ctx.data, await loadStageData(ctx.state.stage, fetchJson), ctx.state.stage);
    } catch (err) {
      console.error(err);
      root.append(h("p.bad", {}, "Không tải được bài học. Kiểm tra mạng rồi tải lại trang."));
      return;
    }
  }

  let mod;
  try {
    mod = await import(`./views/${viewName}.js`);
  } catch {
    root.append(
      h("div.card", {},
        h("p", {}, "Phần này sắp có."),
        h("p", {}, h("a", { href: "#/" }, "← Quay lại Hôm nay")),
      ),
    );
    return;
  }
  try {
    cleanup = (await mod.render(ctx, root)) || null;
  } catch (err) {
    console.error(err);
    root.append(h("div.card", {}, h("p.bad", {}, "Có lỗi khi mở phần này. Thử tải lại trang."), h("p", {}, h("a", { href: "#/" }, "← Quay lại Hôm nay"))));
  }
}

async function boot() {
  ctx.store = await openStore();
  ctx.state = await ctx.store.getState();
  try {
    ctx.data = await loadData();
    ctx.data = applyStageData(ctx.data, await loadStageData(ctx.state.stage, fetchJson), ctx.state.stage);
  } catch (err) {
    console.error(err);
    document.getElementById("app").replaceChildren(h("p.bad", {}, "Không tải được bài học. Kiểm tra mạng rồi tải lại trang."));
    return;
  }
  window.addEventListener("hashchange", route);
  await route();
  // No service worker on localhost, so edits show up on reload while developing.
  if ("serviceWorker" in navigator && location.hostname !== "localhost") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

boot();
