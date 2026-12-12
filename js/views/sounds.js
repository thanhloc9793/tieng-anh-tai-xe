// Mouth-shape cards: a library page (#/sounds) and chips used inside lesson steps.
// Each card can play its example words and minimal pairs while the diagram animates.
import { h } from "../ui.js";
import { SOUND_ORDER, SOUNDS, sideSvg, frontSvg, soundsInPhrase, wordsWithSound, audioUrl } from "../mouth.js";

const player = new Audio();
let playToken = 0;

// Resolves true when the clip ends, false when another clip cut it off; never hangs.
export function playWord(word, slow = false) {
  const token = ++playToken;
  return new Promise((resolve) => {
    const done = () => {
      player.removeEventListener("ended", done);
      player.removeEventListener("error", done);
      clearTimeout(timer);
      resolve(token === playToken);
    };
    const timer = setTimeout(done, 5000);
    player.addEventListener("ended", done);
    player.addEventListener("error", done);
    player.src = audioUrl(word, slow);
    player.play().catch(done);
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (x) => x * x * (3 - 2 * x);

function tween(draw, from, to, ms) {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / ms);
      draw(from + (to - from) * ease(k));
      k < 1 ? requestAnimationFrame(step) : resolve();
    };
    requestAnimationFrame(step);
  });
}

function pic(label) {
  const art = h("div.art");
  return { art, el: h("figure.mpic", {}, art, h("figcaption.muted", {}, label)) };
}

export function soundCard(id, inPhrase = []) {
  const s = SOUNDS[id];
  const side = pic("Nhìn ngang"), front = pic("Nhìn thẳng");
  // Static markup built by mouth.js from fixed data, never user input.
  const draw = (t) => { side.art.innerHTML = sideSvg(id, t); front.art.innerHTML = frontSvg(id, t); };
  draw(1);
  let busy = false;
  const demo = async (word, slow) => {
    if (busy) return;
    busy = true;
    try {
      await tween(draw, 1, 0, 150);
      await tween(draw, 0, 1, slow ? 1100 : 600);
      await playWord(word, slow);
      await wait(250);
    } finally {
      draw(1);
      busy = false;
    }
  };
  const pairBtn = ([a, b]) => h("button.pair", {
    onclick: async () => { if (await playWord(a)) { await wait(500); await playWord(b); } },
  }, h("b", {}, a), " ⇄ ", b);
  return h("div.mouth", {},
    h("h4", {}, h("span.sym", {}, `/${id}/`), ` ${s.name}`),
    h("div.mpics", {}, side.el, front.el),
    h("div.row", {},
      h("button", { onclick: () => demo(s.ex[0], false) }, "▶ Xem miệng + nghe"),
      h("button", { onclick: () => demo(s.ex[0], true) }, "🐢 Chậm")),
    h("p.legend", {},
      s.voiced ? h("span.v", {}, "〰 Cổ họng rung") : h("span.u", {}, "Cổ họng không rung"),
      s.air ? h("span.a", {}, "➜ Có luồng hơi ra") : null,
      s.nasal ? h("span.a", {}, "⤴ Hơi ra mũi") : null,
      s.contact ? h("span.c", {}, "◯ Điểm chạm") : null),
    h("p", {}, s.tip),
    h("p.warn", {}, s.avoid),
    inPhrase.length ? h("p", {}, "Trong câu này: ", h("b", {}, inPhrase.join(", "))) : null,
    h("p.muted", {}, "Ví dụ (chạm để xem và nghe):"),
    h("div.row.words", {}, ...s.ex.map((w) => h("button.word", { onclick: () => demo(w, false) }, `🔊 ${w}`))),
    s.pairs.length ? h("p.muted", {}, "Cặp từ dễ nhầm (chạm để nghe lần lượt):") : null,
    s.pairs.length ? h("div.pairs", {}, ...s.pairs.map(pairBtn)) : null,
    s.pairs.length ? h("a.earlink", { href: `#/ear/${encodeURIComponent(id)}` }, `🎧 Luyện tai âm /${id}/`) : null,
  );
}

// Tap a sound to open its card under the phrase.
export function mouthChips(ipaMap) {
  return soundChips(soundsInPhrase(ipaMap), ipaMap, "👄 Khẩu hình, chạm vào âm để xem:");
}

export function soundChips(ids, ipaMap, label) {
  if (!ids.length) return null;
  const panel = h("div");
  let open = null;
  const chips = ids.map((id) => {
    const b = h("button.chip", { "aria-pressed": "false", onclick: () => {
      const same = open === id;
      for (const c of chips) c.setAttribute("aria-pressed", "false");
      open = same ? null : id;
      if (same) return panel.replaceChildren();
      b.setAttribute("aria-pressed", "true");
      panel.replaceChildren(soundCard(id, wordsWithSound(ipaMap, id)));
    } }, `/${id}/`);
    return b;
  });
  return h("div.mouthbox", {}, h("p.muted", {}, label), h("div.row.chips", {}, ...chips), panel);
}

export async function render(ctx, root, focus) {
  let id = null;
  try { id = focus ? decodeURIComponent(focus) : null; } catch { id = null; }
  const cards = SOUND_ORDER.map((s) => h(`section.card${s === id ? ".focus" : ""}`, {}, soundCard(s)));
  root.append(
    h("header.top", {}, h("a", { href: "#/" }, "← Trang chính"), h("span.muted", {}, "Khẩu hình")),
    h("h2", {}, "Khẩu hình các âm khó"),
    h("p.muted", {}, "Bấm ▶ để xem miệng chuyển động và nghe. Soi gương, làm theo rồi đọc to."),
    h("button.secondary", { onclick: () => ctx.go("#/ear") }, "🎧 Luyện tai: nghe và chọn từ đúng"),
    ...cards,
  );
  const target = cards[SOUND_ORDER.indexOf(id)];
  if (target) requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
}
