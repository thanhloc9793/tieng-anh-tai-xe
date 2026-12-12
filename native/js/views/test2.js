// Stage 2 exit test: hear an unseen picture story and answer 10 picture questions, then answer 15 spoken questions.
import { WAIT_MS, recordExam, retestAllowed, scoreExam2 } from "../exam.js";
import { testOpen, totalHours } from "../plan.js";
import { S2_MEDIA, makePlayer, activityTimer, recordButton, emojiIcons, revealGloss } from "../kit.js";
import { answerTake, verdictNode } from "./qa.js";
import { formatDateVi } from "./test.js";
import { fmtHours, h } from "../ui.js";

const audio = (name) => `${S2_MEDIA}/audio/${name}.mp3`;

export function render(ctx, root) {
  const top = h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Bài kiểm tra GĐ2"), h("span", {}));
  const back = h("p", { style: "margin-top:12px;" }, h("a", { href: "#/" }, "Về Hôm nay"));

  if (!testOpen(ctx.state, ctx.data.stages)) {
    const req = ctx.data.stages?.[1]?.hours?.[1] ?? 500;
    root.append(top, h("section.card", {}, h("p", {}, `Bài kiểm tra mở khi đủ ${req} giờ. Bạn đang có ${fmtHours(totalHours(ctx.state))} giờ.`), back));
    return;
  }
  if (!retestAllowed(ctx.state, Date.now())) {
    const last = (ctx.state.tests || []).filter((t) => t.stage === ctx.state.stage).at(-1);
    root.append(top, h("section.card", {}, h("p", {}, `Lần trước chưa đạt. Có thể làm lại sau ngày ${formatDateVi((last?.at || Date.now()) + WAIT_MS)}.`), back));
    return;
  }

  const player = makePlayer();
  const timer = activityTimer(ctx, "test");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;
  const compAnswers = [];
  const qaAnswers = [];
  let exam = null;

  root.append(top, stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));

  show(
    h("p", {}, "Bài kiểm tra gồm 2 phần:"),
    h("ol", {},
      h("li", {}, "Nghe và xem một truyện chưa gặp, rồi trả lời 10 câu bằng cách chọn hình (mốc đạt 70%)."),
      h("li", {}, "Nghe 15 câu hỏi và trả lời bằng giọng nói (mốc đạt 70%)."),
    ),
    h("button.primary", {
      type: "button",
      onclick: async () => {
        try {
          const res = await fetch("data/s2/exit_test.json");
          if (!res.ok) throw new Error(String(res.status));
          exam = await res.json();
        } catch {
          show(h("p.bad", {}, "Không tải được đề kiểm tra. Kiểm tra mạng rồi thử lại."), back);
          return;
        }
        if (!destroyed) watch();
      },
    }, "Bắt đầu"),
  );

  // Part 1: a picture story told by a US voice. It can be heard twice, like rewatching an episode.
  function watch() {
    const story = exam.comprehension.story;
    let plays = 0;
    const pic = h("div", {});
    const status = h("p.muted", {}, "Phần 1: Nghe và xem truyện. Được nghe tối đa 2 lần.");
    const playBtn = h("button.primary", { type: "button", onclick: () => run() }, "Nghe truyện");
    const doneBtn = h("button", { type: "button", style: "width:100%;margin-top:8px;display:none", onclick: () => { player.stop(); question(0); } }, "Trả lời câu hỏi");
    show(status, pic, playBtn, doneBtn);
    async function run() {
      plays += 1;
      playBtn.style.display = "none";
      doneBtn.style.display = "none";
      timer.setPlaying?.(true);
      for (let n = 0; n < story.length; n++) {
        if (destroyed) return;
        pic.replaceChildren(emojiIcons(ctx.data.s2.icons, story[n].emoji, 110));
        if (!(await player.play(audio(`xs-${n}`)))) await new Promise((r) => setTimeout(r, 1500));
      }
      timer.setPlaying?.(false);
      if (destroyed) return;
      doneBtn.style.display = "";
      if (plays < 2) {
        playBtn.textContent = "Nghe lại lần 2";
        playBtn.style.display = "";
      }
    }
  }

  function question(n) {
    const qs = exam.comprehension.questions;
    if (n >= qs.length) return qaItem(0);
    const q = qs[n];
    const buttons = q.choices.map((c, k) => h("button", {
      type: "button",
      onclick: () => {
        compAnswers[n] = k === q.answer;
        question(n + 1);
      },
    }, emojiIcons(ctx.data.s2.icons, c.emoji, 56)));
    show(
      h("p.muted", {}, `Phần 1 · Câu ${n + 1}/${qs.length}`),
      h("button", { type: "button", onclick: () => player.play(audio(`x-${n}`)) }, "Nghe câu hỏi"),
      h("div.choices", {}, ...buttons),
      h("div.btnrow", {}, ...q.choices.map((c, k) => h("button", { type: "button", onclick: () => player.play(audio(`xc-${n}-${k}`)) }, `Nghe ${k + 1}`))),
      revealGloss(q.choices.map((c, k) => `${k + 1}. ${c.gloss_vi}`).join("  ")),
    );
    player.play(audio(`x-${n}`));
  }

  function qaItem(i) {
    const items = exam.qa.items;
    if (i >= items.length) return finish();
    const it = items[i];
    const result = h("div", {});
    const nextBtn = h("button.primary", { type: "button", style: "display:none", onclick: () => qaItem(i + 1) }, "Câu tiếp");
    const settle = (ok) => {
      qaAnswers[i] = ok;
      result.replaceChildren(verdictNode({ status: ok ? "right" : "wrong" }));
      nextBtn.style.display = "";
    };
    recBtn = recordButton({
      onStart: () => player.stop(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const v = await answerTake({ ctx, blob, item: it });
        if (destroyed) return;
        if (v.status === "right" || v.status === "wrong") {
          qaAnswers[i] = v.status === "right";
          result.replaceChildren(verdictNode(v));
          nextBtn.style.display = "";
        } else {
          result.replaceChildren(verdictNode(v, settle));
        }
      },
    });
    show(
      h("p.muted", {}, `Phần 2 · Câu ${i + 1}/${items.length}`),
      emojiIcons(ctx.data.s2.icons, it.emoji),
      h("button", { type: "button", onclick: () => player.play(audio(`xq-${i}`)) }, "Nghe câu hỏi"),
      recBtn,
      result,
      nextBtn,
    );
    player.play(audio(`xq-${i}`));
  }

  async function finish() {
    const result = scoreExam2(
      { compAnswers: exam.comprehension.questions.map((_, n) => Boolean(compAnswers[n])), qaAnswers: exam.qa.items.map((_, i) => Boolean(qaAnswers[i])) },
      exam,
    );
    ctx.state = recordExam(ctx.state, result);
    await ctx.save();
    show(
      h("h2", {}, "Kết quả bài kiểm tra"),
      h("p", {}, `Hiểu truyện: ${Math.round(result.comp * 100)}% (mốc 70%)`),
      h("p", {}, `Trả lời: ${Math.round(result.qa * 100)}% (mốc 70%)`),
      result.passed
        ? h("p.good", {}, "Đạt! Bạn đã qua giai đoạn 2.")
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
