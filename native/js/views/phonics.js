// Stage 3 letters-and-sounds lesson: see each new letter group and hear its key word, blend words letter by letter, then pick the first letter of heard words.
import { completeSoundLesson, localDate } from "../plan.js";
import { scoreTake } from "../pron.js";
import { unitOfDay, graphemesUpTo, segment, storyForDay, storyWords } from "../phonics.js";
import { sideSvg } from "../../data/js/mouth_draw.mjs";
import { S3_MEDIA, makePlayer, activityTimer, recordButton } from "../kit.js";
import { h } from "../ui.js";

const audio = (name) => `${S3_MEDIA}/audio/${name}.mp3`;
const big = "font-size:56px;font-weight:800;text-align:center;margin:8px 0;letter-spacing:2px;";

// Words to blend today: the unit's new example words, the reviewed groups' words, or (cluster units) longer words from today's story.
export function lessonWords(gpc, unit, story) {
  const u = gpc.units[unit - 1];
  const byG = new Map(gpc.units.flatMap((x) => x.new || []).map((g) => [g.grapheme, g]));
  const fromGroups = (gs) => gs.flatMap((g) => byG.get(g)?.words || []);
  let words = u.new?.length ? fromGroups(u.new.map((g) => g.grapheme)) : u.review?.length ? fromGroups(u.review) : [];
  if (words.length === 0) words = storyWords(story).map((w) => w.toLowerCase()).filter((w) => w.length >= 4);
  return [...new Set(words)].slice(0, 8);
}

export function render(ctx, root) {
  const { gpc, stories } = ctx.data.s3;
  const day = ctx.state.lessonDay;
  const unit = unitOfDay(day);
  const u = gpc.units[unit - 1];
  const taught = graphemesUpTo(gpc, unit);
  const byG = new Map(gpc.units.flatMap((x) => x.new || []).map((g) => [g.grapheme, g]));
  const player = makePlayer();
  const timer = activityTimer(ctx, "sounds");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;

  root.append(h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Âm và chữ"), h("span", {})), stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));

  if (!u) {
    show(h("p", {}, "Đã học hết 250 ngày. Đọc lại truyện, nghe tiếp, rồi làm bài kiểm tra khi đủ giờ."));
    return () => { timer.stop(); player.stop(); };
  }

  const words = lessonWords(gpc, unit, storyForDay(stories, day));
  const groups = (u.new?.length ? u.new.map((g) => g.grapheme) : u.review || []).filter((g) => byG.has(g));
  const keySrc = (g) => audio(`g-${byG.get(g).key}-slow`);

  // Step 1: each letter group, its key word and the mouth picture of its sound.
  function see(i) {
    if (i >= groups.length) return tricky();
    const g = byG.get(groups[i]);
    const mouth = ctx.data.mouth?.[g.ipa[0]];
    const mouthBox = h("div", { style: "max-width:200px;margin:6px auto;" });
    if (mouth) mouthBox.innerHTML = sideSvg(mouth, 1, "");
    show(
      h("p.muted", {}, `${u.focus_vi} · ${i + 1}/${groups.length}`),
      h("p", { style: big }, g.grapheme),
      h("p.lookup", { style: "text-align:center;" }, `/${g.ipa.join("/ hoặc /")}/`),
      mouthBox,
      h("div.btnrow", {},
        h("button", { type: "button", onclick: () => player.play(keySrc(g.grapheme)) }, "Nghe từ khóa"),
        h("button", { type: "button", onclick: () => player.play(audio(`g-${g.words[0]}`)) }, "Nghe ví dụ"),
      ),
      h("button.primary", { type: "button", onclick: () => see(i + 1) }, "Tiếp"),
    );
    player.play(keySrc(g.grapheme));
  }

  // Tricky words of the unit, on its first day: learned by sight.
  function tricky() {
    const list = (day - 1) % 5 === 0 ? u.tricky || [] : [];
    if (list.length === 0) return blend(0);
    show(
      h("p.muted", {}, "Từ đặc biệt: chưa ghép âm được, nhớ cả mặt chữ"),
      ...list.map((w) => h("div.btnrow", { style: "align-items:center;" },
        h("span", { style: "font-size:32px;font-weight:800;min-width:120px;" }, w),
        h("button", { type: "button", onclick: () => player.play(audio(`g-${w.toLowerCase()}`)) }, "Nghe"),
      )),
      h("button.primary", { type: "button", onclick: () => blend(0) }, "Tiếp"),
    );
  }

  // Step 2: tap each letter group to hear its key word, blend, then say the word.
  function blend(i) {
    if (i >= words.length) return firstSound(0, 0);
    const w = words[i];
    const parts = segment(w, taught) || [w];
    const result = h("div", {});
    recBtn = recordButton({
      onStart: () => player.stop(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const res = await scoreTake({ state: ctx.state, blob, referenceText: w });
        if (destroyed) return;
        ctx.state = res.state;
        await ctx.save();
        const total = res.parsed?.overall?.total;
        const cls = total >= 80 ? "good" : total >= 60 ? "warn" : "bad";
        result.replaceChildren(res.messageVi ? h("p.warn", {}, res.messageVi) : h(`p.${cls}`, { style: "font-size:28px;font-weight:800;text-align:center;" }, `${Math.round(total)}`));
      },
    });
    show(
      h("p.muted", {}, `Ghép âm · ${i + 1}/${words.length}`),
      h("div.btnrow", { style: "justify-content:center;" },
        ...parts.map((p) => h("button.chip", { type: "button", style: "font-size:32px;min-width:56px;", onclick: () => byG.has(p) && player.play(keySrc(p)) }, p))),
      h("button", { type: "button", onclick: () => player.play(audio(`g-${w}`)) }, "Ghép"),
      recBtn,
      result,
      h("button.primary", { type: "button", onclick: () => blend(i + 1) }, i + 1 < words.length ? "Từ tiếp" : "Tiếp"),
    );
  }

  // Step 3: hear a word, pick its first letter group among 3.
  function firstSound(i, right) {
    const quizWords = words.slice(0, 5);
    if (i >= quizWords.length) return finish(right, quizWords.length);
    const w = quizWords[i];
    const first = (segment(w, taught) || [w[0]])[0];
    const others = taught.filter((g) => g !== first && g[0] !== first[0]).sort(() => Math.random() - 0.5).slice(0, 2);
    const options = [first, ...others].sort(() => Math.random() - 0.5);
    let answered = false;
    const next = h("button.primary", { type: "button", style: "display:none", onclick: () => firstSound(i + 1, right) }, "Tiếp");
    const buttons = options.map((g) => {
      const b = h("button", {
        type: "button",
        style: "font-size:32px;font-weight:800;",
        onclick: () => {
          if (answered) return;
          answered = true;
          const ok = g === first;
          if (ok) right += 1;
          b.classList.add(ok ? "right" : "wrong");
          buttons[options.indexOf(first)].classList.add("right");
          next.style.display = "";
        },
      }, g);
      return b;
    });
    show(
      h("p.muted", {}, `Nghe và chọn chữ đầu · ${i + 1}/${quizWords.length}`),
      h("button", { type: "button", onclick: () => player.play(audio(`g-${w}`)) }, "Nghe lại"),
      h("div.choices", {}, ...buttons),
      next,
    );
    player.play(audio(`g-${w}`));
  }

  async function finish(right, n) {
    ctx.state = completeSoundLesson(ctx.state, localDate());
    await ctx.save();
    show(
      h("p", {}, `Chọn đúng chữ đầu ${right}/${n}.`),
      h("p.muted", {}, "Bài hôm nay xong. Giờ đọc truyện của ngày."),
      h("a.primary", { href: "#/read" }, "Đọc truyện"),
    );
  }

  see(0);

  return () => {
    destroyed = true;
    timer.stop();
    player.stop();
    recBtn?.cancel();
    ctx.save().catch(() => {});
  };
}
