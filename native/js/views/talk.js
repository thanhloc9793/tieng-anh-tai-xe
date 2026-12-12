// Stage 3 and 4 speaking: answer picture questions in a sentence (3+ words in stage 3, 5+ in stage 4).
// Last day of a unit: stage 3 retells the day's story; stage 4 talks about a picture for two 60-second turns.
import { localDate } from "../plan.js";
import { scoreTake } from "../pron.js";
import { normalize } from "../qa.js";
import { contentDay, storyForDay, unitOfDay, retellScore, sentenceCount } from "../phonics.js";
import { makePlayer, activityTimer, recordButton, emojiIcons, readingStage } from "../kit.js";
import { answerTake, verdictNode } from "./qa.js";
import { h } from "../ui.js";

export const MIN_WORDS = { 3: 3, 4: 5 };
export const RETELL_PASS = 0.5;

// A right meaning said in too few words is "short": stages 3 and 4 ask for whole sentences.
export function talkVerdict(v, minWords = MIN_WORDS[3]) {
  if (v.status === "right" && normalize(v.text || "").split(" ").filter(Boolean).length < minWords) return { ...v, status: "short" };
  return v;
}

// Words per minute and share of a picture's ideas in one or more recognised turns.
export function monologueScore(turns, keys) {
  const words = turns.reduce((n, t) => n + normalize(t.text).split(" ").filter(Boolean).length, 0);
  const secs = turns.reduce((n, t) => n + t.seconds, 0);
  return { words, wpm: secs > 0 ? Math.round((words * 60) / secs) : 0, ideas: retellScore(turns.map((t) => t.text).join(" "), keys) };
}

// Retell one story: recognition only (no pronunciation scores), judged by its key ideas.
export async function retellTake({ ctx, blob, story }) {
  if (!ctx.state.settings?.azureKey) return { status: "self" };
  const res = await scoreTake({ state: ctx.state, blob, referenceText: null });
  ctx.state = res.state;
  await ctx.save();
  if (!res.parsed) return { status: "error", message: res.messageVi };
  const said = res.parsed.display || res.parsed.text;
  return { status: "scored", ratio: retellScore(said, story.retell_keys), sentences: sentenceCount(said), said, seconds: res.seconds || 0 };
}

export function render(ctx, root) {
  const { n: stageN, sd, media } = readingStage(ctx);
  const audio = (name) => `${media}/audio/${name}.mp3`;
  const { talk, stories, icons } = sd;
  const day = contentDay(ctx.state, localDate());
  const unit = unitOfDay(day);
  const items = (talk?.items || []).filter((t) => t.unit === unit);
  const lastDay = day % 5 === 0;
  const story = lastDay && stageN === 3 ? storyForDay(stories, day) : null;
  const picture = lastDay && stageN === 4 ? (talk?.monologue || []).find((m) => m.unit === unit) : null;
  const player = makePlayer();
  const timer = activityTimer(ctx, "speak");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;
  root.append(h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Nói câu"), h("span", {})), stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));

  function ask(i) {
    if (i >= items.length) return story ? retell() : picture ? monologue(0, []) : done();
    const it = items[i];
    const result = h("div", {});
    recBtn = recordButton({
      onStart: () => player.stop(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const v = talkVerdict(await answerTake({ ctx, blob, item: it }), MIN_WORDS[stageN]);
        if (destroyed) return;
        result.replaceChildren(v.status === "short"
          ? h("p.warn", {}, `Đúng ý, nhưng nói cả câu (ít nhất ${MIN_WORDS[stageN]} từ). Nghe câu mẫu rồi thử lại.`)
          : verdictNode(v, () => {}));
      },
    });
    show(
      h("p.muted", {}, `Trả lời bằng câu · ${i + 1}/${items.length}`),
      emojiIcons(icons, it.emoji, 96, media),
      h("div.btnrow", {},
        h("button", { type: "button", onclick: () => player.play(audio(`tq-${it.id}`)) }, "Nghe câu hỏi"),
        h("button", { type: "button", onclick: () => player.play(audio(`ta-${it.id}`)) }, "Nghe câu mẫu"),
      ),
      recBtn,
      result,
      h("button.primary", { type: "button", onclick: () => ask(i + 1) }, "Tiếp"),
    );
    player.play(audio(`tq-${it.id}`));
  }

  function retell() {
    const result = h("div", {});
    recBtn = recordButton({
      maxSecs: 60,
      onStart: () => player.stop(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const r = await retellTake({ ctx, blob, story });
        if (destroyed) return;
        if (r.status === "self") result.replaceChildren(h("p", {}, "Chưa có khóa Azure: tự nghe lại bản ghi và so với truyện."));
        else if (r.status === "error") result.replaceChildren(h("p.warn", {}, r.message));
        else {
          const pct = Math.round(r.ratio * 100);
          result.replaceChildren(
            h(r.ratio >= RETELL_PASS ? "p.good" : "p.warn", { style: "font-size:22px;font-weight:800;" }, `Ý chính: ${pct}% (mốc 50%)`),
            h("p.muted", {}, `Azure nghe được: ${r.said}`),
          );
        }
      },
    });
    show(
      h("p.muted", {}, `Kể lại truyện "${story.title}" (tối đa 60 giây)`),
      h("p", {}, "Nhìn hình, kể lại bằng câu ngắn. Bấm Ghi âm để bắt đầu, Dừng khi xong."),
      h("div", { style: "display:flex;flex-wrap:wrap;gap:6px;justify-content:center;" },
        ...story.pages.map((p) => emojiIcons(icons, p.emoji, 40, media))),
      recBtn,
      result,
      h("button.primary", { type: "button", onclick: done }, "Xong"),
    );
  }

  // Stage 4: two 60-second turns about one picture make the 1-2 minutes of continuous speech.
  function monologue(turn, turns) {
    const result = h("div", {});
    recBtn = recordButton({
      maxSecs: 60,
      onStart: () => player.stop(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const r = await retellTake({ ctx, blob, story: { retell_keys: picture.keys } });
        if (destroyed) return;
        if (r.status === "self") return result.replaceChildren(h("p", {}, "Chưa có khóa Azure: tự nghe lại bản ghi."), nextBtn());
        if (r.status === "error") return result.replaceChildren(h("p.warn", {}, r.message));
        const all = [...turns, { text: r.said, seconds: r.seconds }];
        const s = monologueScore(all, picture.keys);
        result.replaceChildren(
          h("p", { style: "font-size:20px;font-weight:800;" }, `${s.words} từ · ${s.wpm} từ/phút · ý: ${Math.round(s.ideas * 100)}%`),
          h("p.muted", {}, `Azure nghe được: ${r.said}`),
          turn === 0 ? h("button.primary", { type: "button", onclick: () => monologue(1, all) }, "Nói tiếp lượt 2") : nextBtn(),
        );
      },
    });
    const nextBtn = () => h("button.primary", { type: "button", onclick: done }, "Xong");
    show(
      h("p.muted", {}, `Nói liên tục · lượt ${turn + 1}/2 (tối đa 60 giây)`),
      emojiIcons(icons, picture.emoji, 72, media),
      h("p", {}, turn === 0 ? `${picture.prompt} Nói càng nhiều càng tốt, không dừng lâu.` : "Nói tiếp về bức tranh: những gì chưa nói ở lượt 1."),
      h("button", { type: "button", onclick: () => player.play(audio(`mm-${picture.id}`)) }, "Nghe bài mẫu"),
      recBtn,
      result,
    );
  }

  function done() {
    player.stop();
    show(h("p", {}, "Xong phần nói hôm nay."), h("a.primary", { href: "#/" }, "Về Hôm nay"));
  }

  if (items.length === 0 && !story && !picture) done();
  else ask(0);

  return () => {
    destroyed = true;
    timer.stop();
    player.stop();
    recBtn?.cancel();
    ctx.save().catch(() => {});
  };
}
