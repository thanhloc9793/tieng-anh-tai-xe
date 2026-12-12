// Stage 4 spelling lesson, run at the start of reading: one sound, its different spellings side by side; or a word ending with its base words.
// Day 1 of a unit shows everything; days 2-5 go straight to the quiz and shadowing.
import { scoreTake } from "../pron.js";
import { unitOfDay } from "../phonics.js";
import { recordButton } from "../kit.js";
import { h } from "../ui.js";

const big = "font-size:44px;font-weight:800;text-align:center;margin:6px 0;";
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

// Every spelling taught up to this stage 4 unit (all of stage 3 first), as {grapheme, ipa, words, key}.
export function spellingsUpTo(s3gpc, s4gpc, unit) {
  return [
    ...s3gpc.units.flatMap((u) => u.new || []),
    ...s4gpc.units.filter((u) => u.n <= unit).flatMap((u) => u.new || []),
  ];
}

// Spellings that share a sound with g, g itself included, at most one entry per spelling.
export function sameSound(all, g) {
  const seen = new Set();
  return all.filter((x) => x.ipa.some((p) => g.ipa.includes(p)) && !seen.has(x.grapheme) && seen.add(x.grapheme));
}

// Wrong-but-plausible written forms of base + affix, for the "which spelling" quiz.
export function affixOptions(base, right, affix) {
  const plain = affix.startsWith("-") ? base + affix.slice(1) : affix.endsWith("-") ? affix.slice(0, -1) + base : base + affix;
  const doubled = affix.startsWith("-") ? base + base.slice(-1) + affix.slice(1) : plain;
  return shuffle([...new Set([right, plain, doubled])]).slice(0, 3);
}

export function spellLesson({ ctx, sd, media, day, show, player, onDone }) {
  const unit = unitOfDay(day);
  const u = sd.gpc.units[unit - 1];
  const audio = (name) => `${media}/audio/${name}.mp3`;
  const firstDay = (day - 1) % 5 === 0;
  if (!u) return onDone();
  const all = spellingsUpTo(ctx.data.s3.gpc, sd.gpc, unit);
  const byG = new Map(all.map((g) => [g.grapheme, g]));
  const focus = u.new?.length ? u.new : (u.review || []).map((g) => byG.get(g)).filter(Boolean);
  const affixes = u.affixes?.length ? u.affixes : sd.gpc.units.flatMap((x) => x.affixes || []).filter((a) => (u.review || []).includes(a.affix));
  let recBtn = null;

  const intro = () => {
    if (!firstDay) return quiz(0, 0);
    if (focus.length) return sound(0);
    if (affixes.length) return pairs(0);
    return onDone();
  };

  // One sound: the new spelling big, then every spelling of that sound with two words each.
  function sound(i) {
    if (i >= focus.length) return affixes.length ? pairs(0) : quiz(0, 0);
    const g = focus[i];
    show(
      h("p.muted", {}, `${u.focus_vi}`),
      h("p", { style: big }, g.grapheme.replace("-", "…")),
      h("p.muted", { style: "text-align:center;" }, "Cùng một âm, nhiều cách viết:"),
      ...sameSound(all, g).map((x) => h("div.btnrow", { style: "align-items:center;" },
        h("span", { style: "font-size:26px;font-weight:800;min-width:70px;" }, x.grapheme.replace("-", "…")),
        ...x.words.slice(0, 2).map((w) => h("button", { type: "button", onclick: () => player.play(audio(`g-${w.toLowerCase()}`)) }, w)),
      )),
      h("button.primary", { type: "button", onclick: () => sound(i + 1) }, "Tiếp"),
    );
    player.play(audio(`g-${g.words[0].toLowerCase()}`));
  }

  // A word ending: each base and its changed form, heard one after the other.
  function pairs(i) {
    if (i >= affixes.length) return quiz(0, 0);
    const a = affixes[i];
    show(
      h("p.muted", {}, u.focus_vi),
      h("p", { style: big }, a.affix),
      ...a.words.map(([b, w]) => h("div.btnrow", { style: "align-items:center;" },
        h("button", { type: "button", onclick: () => player.playAll([audio(`g-${b.toLowerCase()}`), audio(`g-${w.toLowerCase()}`)]) }, `${b} → ${w}`),
      )),
      h("button.primary", { type: "button", onclick: () => pairs(i + 1) }, "Tiếp"),
    );
  }

  // Quiz: hear a word, pick how it is written.
  const items = shuffle([
    ...focus.flatMap((g) => g.words.map((w) => ({ word: w, options: shuffle([w, ...sameSound(all, g).filter((x) => x.grapheme !== g.grapheme && !x.grapheme.includes("-")).slice(0, 2).map((x) => respell(w, g.grapheme, x.grapheme))]) }))),
    ...affixes.flatMap((a) => a.words.map(([b, w]) => ({ word: w, options: affixOptions(b, w, a.affix) }))),
  ].filter((it) => new Set(it.options).size > 1)).slice(0, 5);

  function quiz(i, right) {
    if (i >= items.length) return shadow(0);
    const it = items[i];
    let answered = false;
    const next = h("button.primary", { type: "button", style: "display:none", onclick: () => quiz(i + 1, right) }, "Tiếp");
    const options = [...new Set(it.options)];
    const buttons = options.map((o) => {
      const b = h("button", {
        type: "button",
        style: "font-size:24px;font-weight:700;",
        onclick: () => {
          if (answered) return;
          answered = true;
          const ok = o === it.word;
          if (ok) right += 1;
          b.classList.add(ok ? "right" : "wrong");
          buttons[options.indexOf(it.word)].classList.add("right");
          next.style.display = "";
        },
      }, o);
      return b;
    });
    show(
      h("p.muted", {}, `Nghe rồi chọn cách viết đúng · ${i + 1}/${items.length}`),
      h("button", { type: "button", onclick: () => player.play(audio(`g-${it.word.toLowerCase()}`)) }, "Nghe lại"),
      h("div.choices", {}, ...buttons),
      next,
    );
    player.play(audio(`g-${it.word.toLowerCase()}`));
  }

  // Shadow: read 4 of the unit's words aloud, scored.
  const shadowWords = shuffle([...focus.flatMap((g) => g.words), ...affixes.flatMap((a) => a.words.map((p) => p[1]))]).slice(0, 4);
  function shadow(i) {
    if (i >= shadowWords.length) return onDone();
    const w = shadowWords[i];
    const result = h("div", {});
    recBtn = recordButton({
      onStart: () => player.stop(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const res = await scoreTake({ state: ctx.state, blob, referenceText: w });
        ctx.state = res.state;
        await ctx.save();
        const total = res.parsed?.overall?.total;
        const cls = total >= 80 ? "good" : total >= 60 ? "warn" : "bad";
        result.replaceChildren(res.messageVi ? h("p.warn", {}, res.messageVi) : h(`p.${cls}`, { style: "font-size:28px;font-weight:800;text-align:center;" }, `${Math.round(total)}`));
      },
    });
    show(
      h("p.muted", {}, `Đọc to · ${i + 1}/${shadowWords.length}`),
      h("p", { style: big }, w),
      h("button", { type: "button", onclick: () => player.play(audio(`g-${w.toLowerCase()}`)) }, "Nghe mẫu"),
      recBtn,
      result,
      h("button.primary", { type: "button", onclick: () => shadow(i + 1) }, i + 1 < shadowWords.length ? "Từ tiếp" : "Đọc truyện"),
    );
  }

  intro();
}

// The word written with another spelling of the same sound: "rain" with ay -> "rayn". Split spellings are left out by the caller.
export function respell(word, from, to) {
  const w = word.toLowerCase();
  if (from.includes("-")) {
    const v = from[0];
    const m = w.match(new RegExp(`${v}([^aeiou]{1,2})e$`));
    return m ? w.slice(0, m.index) + to + m[1] : w;
  }
  const i = w.indexOf(from);
  return i < 0 ? w : w.slice(0, i) + to + w.slice(i + from.length);
}
