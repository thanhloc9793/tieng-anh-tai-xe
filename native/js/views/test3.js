// Stage 3 exit test: read 30 unseen decodable words (some made-up) aloud, then hear and see an unseen picture story and retell it in up to 60 seconds.
import { WAIT_MS, recordExam, retestAllowed, scoreExam3 } from "../exam.js";
import { testOpen, totalHours } from "../plan.js";
import { scoreTake } from "../pron.js";
import { S3_MEDIA, makePlayer, activityTimer, recordButton, emojiIcons } from "../kit.js";
import { retellTake } from "./talk.js";
import { formatDateVi } from "./test.js";
import { fmtHours, h } from "../ui.js";

const audio = (name) => `${S3_MEDIA}/audio/${name}.mp3`;

export function render(ctx, root) {
  const top = h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Bài kiểm tra GĐ3"), h("span", {}));
  const back = h("p", { style: "margin-top:12px;" }, h("a", { href: "#/" }, "Về Hôm nay"));

  if (!testOpen(ctx.state, ctx.data.stages)) {
    const req = ctx.data.stages?.[2]?.hours?.[1] ?? 1000;
    root.append(top, h("section.card", {}, h("p", {}, `Bài kiểm tra mở khi đủ ${req} giờ. Bạn đang có ${fmtHours(totalHours(ctx.state))} giờ.`), back));
    return;
  }
  if (!retestAllowed(ctx.state, Date.now())) {
    const last = (ctx.state.tests || []).filter((t) => t.stage === ctx.state.stage).at(-1);
    root.append(top, h("section.card", {}, h("p", {}, `Lần trước chưa đạt. Có thể làm lại sau ngày ${formatDateVi((last?.at || Date.now()) + WAIT_MS)}.`), back));
    return;
  }

  const { icons } = ctx.data.s3;
  const player = makePlayer();
  const timer = activityTimer(ctx, "test");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;
  const wordScores = [];
  let exam = null;
  root.append(top, stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));
  const keyless = !ctx.state.settings?.azureKey;

  show(
    h("p", {}, "Bài kiểm tra gồm 2 phần:"),
    h("ol", {},
      h("li", {}, "Đọc to 30 từ chưa gặp. Có từ không có nghĩa: cứ ghép âm mà đọc (mốc đạt 80%)."),
      h("li", {}, "Nghe và xem một truyện chưa gặp, rồi kể lại trong tối đa 60 giây (mốc 50% ý chính, ít nhất 4 câu)."),
    ),
    keyless ? h("p.warn", {}, "Chưa có khóa Azure: bạn sẽ tự chấm từng phần.") : null,
    h("button.primary", {
      type: "button",
      onclick: async () => {
        try {
          const res = await fetch("data/s3/exit_test.json");
          if (!res.ok) throw new Error(String(res.status));
          exam = await res.json();
        } catch {
          show(h("p.bad", {}, "Không tải được đề kiểm tra. Kiểm tra mạng rồi thử lại."), back);
          return;
        }
        if (!destroyed) word(0);
      },
    }, "Bắt đầu"),
  );

  function word(i) {
    const list = exam.reading.words;
    if (i >= list.length) return story();
    const w = list[i];
    const result = h("div", {});
    const next = h("button.primary", { type: "button", style: "display:none", onclick: () => word(i + 1) }, "Từ tiếp");
    const selfMark = () => result.replaceChildren(
      h("button", { type: "button", onclick: () => player.play(audio(`x3w-${w}`)) }, "Nghe đáp án"),
      h("div.btnrow", {},
        h("button", { type: "button", onclick: () => { wordScores[i] = 100; word(i + 1); } }, "Đọc đúng"),
        h("button", { type: "button", onclick: () => { wordScores[i] = 0; word(i + 1); } }, "Đọc sai"),
      ));
    recBtn = recordButton({
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const res = await scoreTake({ state: ctx.state, blob, referenceText: w });
        if (destroyed) return;
        ctx.state = res.state;
        await ctx.save();
        if (!res.parsed) {
          result.replaceChildren(h("p.warn", {}, res.messageVi || "Thử ghi lại."));
          return;
        }
        wordScores[i] = res.parsed.overall.total;
        result.replaceChildren(h("p", { style: "text-align:center;" }, "Đã ghi."));
        next.style.display = "";
      },
    });
    show(
      h("p.muted", {}, `Phần 1 · Từ ${i + 1}/${list.length}`),
      h("p", { style: "font-size:56px;font-weight:800;text-align:center;margin:16px 0;" }, w),
      keyless ? h("p", {}, "Đọc to từ này, rồi nghe đáp án và tự chấm.") : recBtn,
      result,
      next,
    );
    if (keyless) selfMark();
  }

  // Part 2: the story is shown with its text and told once; the learner may replay it once more.
  function story() {
    const pages = exam.retell.story.pages;
    let plays = 0;
    const pic = h("div", {});
    const text = h("p", { style: "font-size:22px;text-align:center;min-height:3em;" });
    const playBtn = h("button.primary", { type: "button", onclick: () => run() }, "Nghe truyện");
    const goBtn = h("button", { type: "button", style: "width:100%;margin-top:8px;display:none", onclick: () => { player.stop(); retell(); } }, "Kể lại");
    show(h("p.muted", {}, `Phần 2: ${exam.retell.story.title}. Được nghe tối đa 2 lần.`), pic, text, playBtn, goBtn);
    async function run() {
      plays += 1;
      playBtn.style.display = "none";
      goBtn.style.display = "none";
      for (let n = 0; n < pages.length; n++) {
        if (destroyed) return;
        pic.replaceChildren(emojiIcons(icons, pages[n].emoji, 100, S3_MEDIA));
        text.textContent = pages[n].text;
        if (!(await player.play(audio(`x3-${n}`)))) await new Promise((r) => setTimeout(r, 2500));
      }
      if (destroyed) return;
      goBtn.style.display = "";
      if (plays < 2) {
        playBtn.textContent = "Nghe lại lần 2";
        playBtn.style.display = "";
      }
    }
  }

  function retell() {
    const result = h("div", {});
    recBtn = recordButton({
      maxSecs: 60,
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const r = await retellTake({ ctx, blob, story: { retell_keys: exam.retell.retell_keys } });
        if (destroyed) return;
        if (r.status === "self") {
          result.replaceChildren(
            h("p", {}, "Tự chấm: bạn kể được ít nhất một nửa ý chính, bằng ít nhất 4 câu?"),
            h("div.btnrow", {},
              h("button", { type: "button", onclick: () => finish(1, exam.retell.min_sentences) }, "Có"),
              h("button", { type: "button", onclick: () => finish(0, 0) }, "Không"),
            ));
        } else if (r.status === "error") {
          result.replaceChildren(h("p.warn", {}, r.message));
        } else {
          finish(r.ratio, r.sentences);
        }
      },
    });
    show(
      h("p.muted", {}, "Phần 2: kể lại (tối đa 60 giây)"),
      h("div", { style: "display:flex;flex-wrap:wrap;gap:6px;justify-content:center;" },
        ...exam.retell.story.pages.map((p) => emojiIcons(icons, p.emoji, 36, S3_MEDIA))),
      recBtn,
      result,
    );
  }

  async function finish(retell, sentences) {
    const result = scoreExam3({ wordScores: exam.reading.words.map((_, i) => wordScores[i] ?? 0), retell, sentences }, exam);
    ctx.state = recordExam(ctx.state, result);
    await ctx.save();
    show(
      h("h2", {}, "Kết quả bài kiểm tra"),
      h("p", {}, `Đọc từ: ${Math.round(result.read * 100)}% (mốc 80%)`),
      h("p", {}, `Kể lại: ${Math.round(result.retell * 100)}% ý chính (mốc 50%), ${result.sentences} câu (ít nhất 4)`),
      result.passed
        ? h("p.good", {}, "Đạt! Bạn đã qua giai đoạn 3.")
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
