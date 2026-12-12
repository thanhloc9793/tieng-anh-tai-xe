// Stage 3 and 4 reading: the day's decodable story page by page. Hear it with each word lit as it is spoken, tap a word to hear it, then read the page aloud and see weak words in red.
import { completeSoundLesson, localDate } from "../plan.js";
import { scoreTake } from "../pron.js";
import { contentDay, storyForDay } from "../phonics.js";
import { activityTimer, recordButton, emojiIcons, makePlayer, readingStage } from "../kit.js";
import { spellLesson } from "./spell4.js";
import { patternStep, patternForDay } from "./pattern.js";
import { h } from "../ui.js";

// Word tokens of a page in the order edge-tts reports word boundaries.
export function pageTokens(text) {
  return String(text).split(/(\s+)/).filter((p) => p.length > 0);
}

export function render(ctx, root) {
  const { n: stageN, sd, media } = readingStage(ctx);
  const { stories, icons, timing } = sd;
  const audio = (name) => `${media}/audio/${name}.mp3`;
  const day = contentDay(ctx.state, localDate());
  // Stage 4 has no separate letters time: the day's spelling lesson opens reading, and finishing the story ends the lesson day.
  const lessonDone = ctx.state.soundsDoneOn === localDate();
  const story = storyForDay(stories, day);
  const player = makePlayer();
  const timer = activityTimer(ctx, "read");
  const el = new Audio();
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;
  let raf = 0;
  let stopAt = null;

  root.append(h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Đọc truyện"), h("span", {})), stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));

  if (!story) {
    show(h("p", {}, "Hết truyện mới. Đọc lại các truyện cũ trong phần Ôn thẻ."));
    return () => timer.stop();
  }

  function stopAudio() {
    cancelAnimationFrame(raf);
    stopAt = null;
    el.pause();
  }

  function page(i) {
    stopAudio();
    const pg = story.pages[i];
    const times = timing?.[story.id]?.[i] || [];
    const tokens = pageTokens(pg.text);
    const spans = [];
    const line = h("p", { style: "font-size:26px;line-height:1.6;margin:12px 0;" }, ...tokens.map((t) => {
      if (/^\s+$/.test(t)) return t;
      const k = spans.length;
      const s = h("span", { style: "border-radius:6px;padding:0 2px;cursor:pointer;", onclick: () => playWord(k) }, t);
      spans.push(s);
      return s;
    }));
    // The lit word gets dark text on yellow; otherwise its score colour (dataset.c) or the theme's.
    const mark = (k) => spans.forEach((s, n) => {
      s.style.background = n === k ? "#ffe58a" : "";
      s.style.color = n === k ? "#111" : s.dataset.c || "";
    });
    const src = audio(`p-${story.id}-${i}`);

    function follow() {
      const ms = el.currentTime * 1000;
      const k = times.findIndex(([a, b]) => ms >= a && ms < b);
      mark(k);
      if (stopAt != null && ms >= stopAt) {
        stopAudio();
        mark(-1);
        return;
      }
      if (!el.paused) raf = requestAnimationFrame(follow);
      else mark(-1);
    }
    function playFrom(startMs, endMs) {
      stopAudio();
      if (!el.src.endsWith(src)) el.src = src;
      el.currentTime = startMs / 1000;
      stopAt = endMs;
      el.play().then(() => { raf = requestAnimationFrame(follow); }).catch(() => {});
    }
    function playWord(k) {
      const t = times[k];
      if (t) playFrom(t[0], t[1] + 80);
    }

    const result = h("div", {});
    recBtn = recordButton({
      onStart: () => stopAudio(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const res = await scoreTake({ state: ctx.state, blob, referenceText: pg.text });
        if (destroyed) return;
        ctx.state = res.state;
        await ctx.save();
        if (res.messageVi) {
          result.replaceChildren(h("p.warn", {}, res.messageVi));
          return;
        }
        res.parsed.words.forEach((w, n) => {
          if (!spans[n]) return;
          spans[n].dataset.c = w.score < 60 || w.error === "Omission" ? "var(--bad)" : "var(--good, #1a7f37)";
          spans[n].style.color = spans[n].dataset.c;
        });
        const total = Math.round(res.parsed.overall.total);
        result.replaceChildren(h("p", { style: "text-align:center;" }, `Điểm trang: ${total}. Chữ đỏ: chạm để nghe, rồi đọc lại.`));
      },
    });

    show(
      h("p.muted", {}, `${story.title} · Trang ${i + 1}/${story.pages.length}`),
      emojiIcons(icons, pg.emoji, 80, media),
      line,
      h("div.btnrow", {},
        h("button", { type: "button", onclick: () => playFrom(0, null) }, "Nghe"),
        i > 0 ? h("button", { type: "button", onclick: () => page(i - 1) }, "Trang trước") : null,
      ),
      recBtn,
      result,
      h("button.primary", { type: "button", onclick: () => (i + 1 < story.pages.length ? page(i + 1) : done()) }, i + 1 < story.pages.length ? "Trang sau" : "Xong"),
    );
    playFrom(0, null);
  }

  async function done() {
    stopAudio();
    if (stageN === 4 && !lessonDone) {
      ctx.state = completeSoundLesson(ctx.state, localDate());
      await ctx.save();
    }
    const pattern = stageN === 4 ? patternForDay(sd.patterns, day) : null;
    if (pattern && !destroyed) {
      patternStep({ pattern, show, onDone: finished });
      return;
    }
    finished();
  }

  function finished() {
    show(
      h("p", {}, "Đọc xong truyện hôm nay. Đọc lại thêm một lần nếu còn thời gian: lần hai trôi hơn."),
      h("div.btnrow", {},
        h("button", { type: "button", onclick: () => page(0) }, "Đọc lại"),
        h("a.primary", { href: "#/" }, "Về Hôm nay"),
      ),
    );
  }

  if (stageN === 4 && !lessonDone) spellLesson({ ctx, sd, media, day, show, player, onDone: () => !destroyed && page(0) });
  else page(0);

  return () => {
    destroyed = true;
    timer.stop();
    stopAudio();
    player.stop();
    recBtn?.cancel();
    ctx.save().catch(() => {});
  };
}
