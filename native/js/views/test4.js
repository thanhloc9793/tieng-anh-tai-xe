// Stage 4 exit test: read an unseen top Key Stage 1 story aloud page by page, answer 6 written questions, then talk about a picture for two 60-second turns.
import { WAIT_MS, recordExam, retestAllowed, scoreExam4 } from "../exam.js";
import { testOpen, totalHours } from "../plan.js";
import { scoreTake } from "../pron.js";
import { sentenceCount } from "../phonics.js";
import { makePlayer, activityTimer, recordButton, emojiIcons } from "../kit.js";
import { retellTake, monologueScore } from "./talk.js";
import { formatDateVi } from "./test.js";
import { fmtHours, h } from "../ui.js";

const MEDIA = "data/s4/media";
const audio = (name) => `${MEDIA}/audio/${name}.mp3`;

export function render(ctx, root) {
  const top = h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Bài kiểm tra GĐ4"), h("span", {}));
  const back = h("p", { style: "margin-top:12px;" }, h("a", { href: "#/" }, "Về Hôm nay"));

  if (!testOpen(ctx.state, ctx.data.stages)) {
    const req = ctx.data.stages?.[3]?.hours?.[1] ?? 1700;
    root.append(top, h("section.card", {}, h("p", {}, `Bài kiểm tra mở khi đủ ${req} giờ. Bạn đang có ${fmtHours(totalHours(ctx.state))} giờ.`), back));
    return;
  }
  if (!retestAllowed(ctx.state, Date.now())) {
    const last = (ctx.state.tests || []).filter((t) => t.stage === ctx.state.stage).at(-1);
    root.append(top, h("section.card", {}, h("p", {}, `Lần trước chưa đạt. Có thể làm lại sau ngày ${formatDateVi((last?.at || Date.now()) + WAIT_MS)}.`), back));
    return;
  }

  const icons = ctx.data.s4.icons;
  const keyless = !ctx.state.settings?.azureKey;
  const player = makePlayer();
  const timer = activityTimer(ctx, "test");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;
  let exam = null;
  const pages = [];
  const answers = [];
  root.append(top, stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));

  show(
    h("p", {}, "Bài kiểm tra gồm 2 phần:"),
    h("ol", {},
      h("li", {}, "Đọc to một truyện chưa gặp, từng trang (mốc: phát âm 70, trôi chảy 60), rồi trả lời 6 câu hỏi (mốc 70%)."),
      h("li", {}, "Nói về một bức tranh trong 2 lượt, mỗi lượt tối đa 60 giây (mốc: 120 từ, 50% ý, ít nhất 8 câu)."),
    ),
    keyless ? h("p.warn", {}, "Chưa có khóa Azure: bạn sẽ tự chấm.") : null,
    h("button.primary", {
      type: "button",
      onclick: async () => {
        try {
          const res = await fetch("data/s4/exit_test.json");
          if (!res.ok) throw new Error(String(res.status));
          exam = await res.json();
        } catch {
          show(h("p.bad", {}, "Không tải được đề kiểm tra. Kiểm tra mạng rồi thử lại."), back);
          return;
        }
        if (!destroyed) page(0);
      },
    }, "Bắt đầu"),
  );

  function page(i) {
    const list = exam.reading.story.pages;
    if (i >= list.length) return question(0);
    const pg = list[i];
    const result = h("div", {});
    const next = h("button.primary", { type: "button", style: "display:none", onclick: () => page(i + 1) }, "Trang sau");
    const self = () => result.replaceChildren(h("div.btnrow", {},
      h("button", { type: "button", onclick: () => { pages[i] = { pron: 100, fluency: 100 }; page(i + 1); } }, "Đọc trôi, đúng"),
      h("button", { type: "button", onclick: () => { pages[i] = { pron: 0, fluency: 0 }; page(i + 1); } }, "Còn vấp nhiều"),
    ));
    recBtn = recordButton({
      maxSecs: 60,
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const res = await scoreTake({ state: ctx.state, blob, referenceText: pg.text });
        if (destroyed) return;
        ctx.state = res.state;
        await ctx.save();
        if (!res.parsed) return result.replaceChildren(h("p.warn", {}, res.messageVi || "Thử ghi lại."));
        pages[i] = { pron: res.parsed.overall.total, fluency: res.parsed.overall.fluency };
        result.replaceChildren(h("p", {}, "Đã ghi."));
        next.style.display = "";
      },
    });
    show(
      h("p.muted", {}, `Phần 1 · ${exam.reading.story.title} · Trang ${i + 1}/${list.length}`),
      emojiIcons(icons, pg.emoji, 72, MEDIA),
      h("p", { style: "font-size:22px;line-height:1.6;" }, pg.text),
      keyless ? h("p", {}, "Đọc to trang này, rồi tự chấm.") : recBtn,
      result,
      next,
    );
    if (keyless) self();
  }

  function question(i) {
    const qs = exam.reading.questions;
    if (i >= qs.length) return talk(0, []);
    const q = qs[i];
    show(
      h("p.muted", {}, `Phần 1 · Câu ${i + 1}/${qs.length}`),
      h("p", { style: "font-size:22px;" }, q.q),
      h("div", { style: "display:grid;gap:8px;" }, ...q.choices.map((c, k) => h("button", { type: "button", onclick: () => { answers[i] = k === q.answer; question(i + 1); } }, c))),
    );
  }

  function talk(turn, turns) {
    const pic = exam.speaking.picture;
    const result = h("div", {});
    recBtn = recordButton({
      maxSecs: 60,
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const r = await retellTake({ ctx, blob, story: { retell_keys: pic.keys } });
        if (destroyed) return;
        if (r.status === "self") {
          if (turn === 0) return talk(1, turns);
          return result.replaceChildren(
            h("p", {}, "Tự chấm: bạn nói được gần 2 phút, nhắc tới phần lớn bức tranh, không dừng lâu?"),
            h("div.btnrow", {},
              h("button", { type: "button", onclick: () => finish({ words: exam.speaking.min_words, ideas: 1, sentences: exam.speaking.min_sentences }) }, "Có"),
              h("button", { type: "button", onclick: () => finish({ words: 0, ideas: 0, sentences: 0 }) }, "Không"),
            ));
        }
        if (r.status === "error") return result.replaceChildren(h("p.warn", {}, r.message));
        const all = [...turns, { text: r.said, seconds: r.seconds }];
        if (turn === 0) return talk(1, all);
        const s = monologueScore(all, pic.keys);
        finish({ words: s.words, ideas: s.ideas, sentences: sentenceCount(all.map((t) => t.text).join(" ")) });
      },
    });
    show(
      h("p.muted", {}, `Phần 2 · lượt ${turn + 1}/2 (tối đa 60 giây)`),
      emojiIcons(icons, pic.emoji, 80, MEDIA),
      h("p", {}, turn === 0 ? pic.prompt : "Nói tiếp: những gì chưa nói ở lượt 1."),
      recBtn,
      result,
    );
  }

  async function finish(talkResult) {
    const result = scoreExam4({
      pages: exam.reading.story.pages.map((_, i) => pages[i] || { pron: 0, fluency: 0 }),
      answers: exam.reading.questions.map((_, i) => Boolean(answers[i])),
      ...talkResult,
    }, exam);
    ctx.state = recordExam(ctx.state, result);
    await ctx.save();
    show(
      h("h2", {}, "Kết quả bài kiểm tra"),
      h("p", {}, `Đọc: phát âm ${Math.round(result.pron)} (mốc 70), trôi chảy ${Math.round(result.fluency)} (mốc 60)`),
      h("p", {}, `Hiểu truyện: ${Math.round(result.comp * 100)}% (mốc 70%)`),
      h("p", {}, `Nói: ${result.words} từ (mốc 120), ý ${Math.round(result.ideas * 100)}% (mốc 50%), ${result.sentences} câu (ít nhất 8)`),
      result.passed
        ? h("p.good", {}, "Đạt! Bạn đã qua giai đoạn 4.")
        : h("p.warn", {}, "Chưa đạt. Học tiếp, giờ học vẫn được cộng. Làm lại sau 7 ngày."),
      h("a.primary", { href: "#/" }, "Về Hôm nay"),
    );
  }

  return () => {
    destroyed = true;
    timer.stop();
    player.stop();
    recBtn?.cancel();
    ctx.save().catch(() => {});
  };
}
