// Stage 5 milestone test (2,500 hours): listen to a podcast and answer, read an article and answer, read a passage aloud,
// write a paragraph, then give an opinion in two 60-second turns. Passing marks the course done; the learner keeps going either way.
import { WAIT_MS, recordExam, retestAllowed, scoreExam5 } from "../exam.js";
import { testOpen, totalHours } from "../plan.js";
import { scoreTake } from "../pron.js";
import { sentenceCount } from "../phonics.js";
import { activityTimer, recordButton } from "../kit.js";
import { loadWords, writingReport, wordsOf } from "../book5.js";
import { retellTake, monologueScore } from "./talk.js";
import { formatDateVi } from "./test.js";
import { fmtHours, h } from "../ui.js";

async function fetchText(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`fetch-${res.status}:${path}`);
  return res.text();
}

export function render(ctx, root) {
  const top = h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Bài kiểm tra mốc"), h("span", {}));
  const back = h("p", { style: "margin-top:12px;" }, h("a", { href: "#/" }, "Về Hôm nay"));
  if (!testOpen(ctx.state, ctx.data.stages)) {
    const req = ctx.data.stages?.[4]?.hours?.[1] ?? 2500;
    root.append(top, h("section.card", {}, h("p", {}, `Bài kiểm tra mốc mở khi đủ ${req} giờ. Bạn đang có ${fmtHours(totalHours(ctx.state))} giờ.`), back));
    return;
  }
  if (!retestAllowed(ctx.state, Date.now())) {
    const last = (ctx.state.tests || []).filter((t) => t.stage === ctx.state.stage).at(-1);
    root.append(top, h("section.card", {}, h("p", {}, `Lần trước chưa đạt. Có thể làm lại sau ngày ${formatDateVi((last?.at || Date.now()) + WAIT_MS)}.`), back));
    return;
  }

  const exam = ctx.data.s5.exam;
  const t = exam.thresholds;
  const keyless = !ctx.state.settings?.azureKey;
  const timer = activityTimer(ctx, "test");
  const stageEl = h("div", {});
  const el = new Audio();
  let destroyed = false;
  let recBtn = null;
  const res = { listen: [], read: [], pron: 0, fluency: 0, write: null };
  root.append(top, stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));

  // Multiple-choice questions, one at a time, answers into `into`.
  function quiz(title, questions, into, i, onEnd, extra = null) {
    if (i >= questions.length) return onEnd();
    const q = questions[i];
    show(h("p.muted", {}, `${title} · câu ${i + 1}/${questions.length}`), extra, h("p", { style: "font-size:20px;" }, q.q),
      ...q.choices.map((c, k) => h("button.secondary", { type: "button", onclick: () => { into[i] = k === q.answer; quiz(title, questions, into, i + 1, onEnd, extra); } }, c)));
  }

  function listening() {
    el.src = exam.listening.audio;
    show(
      h("p.muted", {}, "Phần 1 · Nghe"),
      h("p", {}, "Nghe một đoạn podcast khoảng 3 phút. Được nghe 2 lần. Nghe xong thì trả lời 8 câu hỏi."),
      h("div.btnrow", {},
        h("button", { type: "button", onclick: () => el.play().catch(() => {}) }, "Phát"),
        h("button", { type: "button", onclick: () => el.pause() }, "Dừng"),
      ),
      h("button.primary", { type: "button", onclick: () => { el.pause(); quiz("Nghe", exam.listening.questions, res.listen, 0, reading); } }, "Trả lời câu hỏi"),
    );
  }

  function reading() {
    show(
      h("p.muted", {}, "Phần 2 · Đọc"),
      h("h2", {}, exam.reading.title),
      ...exam.reading.text.split(/\n+/).map((p) => h("p", { style: "line-height:1.7;" }, p)),
      h("button.primary", { type: "button", onclick: () => quiz("Đọc", exam.reading.questions, res.read, 0, readAloud) }, "Trả lời câu hỏi"),
    );
  }

  function readAloud() {
    const result = h("div", {});
    const nextBtn = h("button.primary", { type: "button", onclick: () => writing() }, "Tiếp: viết");
    recBtn = recordButton({
      maxSecs: 60,
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const r = await scoreTake({ state: ctx.state, blob, referenceText: exam.reading.read_aloud });
        if (destroyed) return;
        ctx.state = r.state;
        await ctx.save();
        if (r.messageVi) return result.replaceChildren(h("p.warn", {}, r.messageVi));
        res.pron = r.parsed.overall.total;
        res.fluency = r.parsed.overall.fluency ?? 0;
        result.replaceChildren(h("p", {}, `Phát âm ${Math.round(res.pron)} (mốc ${t.pron}) · trôi chảy ${Math.round(res.fluency)} (mốc ${t.fluency})`));
      },
    });
    show(h("p.muted", {}, "Phần 2 · Đọc to (tối đa 60 giây)"), h("p", { style: "font-size:20px;line-height:1.7;" }, exam.reading.read_aloud),
      keyless ? h("div", {}, h("p.warn", {}, "Chưa có khóa Azure: tự chấm."),
        h("button.secondary", { type: "button", onclick: () => { res.pron = t.pron; res.fluency = t.fluency; nextBtn.click(); } }, "Tôi đọc rõ, trôi"),
        h("button.secondary", { type: "button", onclick: () => nextBtn.click() }, "Chưa trôi")) : recBtn,
      result, keyless ? null : nextBtn);
  }

  async function writing() {
    let words;
    try {
      words = await loadWords(fetchText);
    } catch {
      return show(h("p.bad", {}, "Không tải được danh sách từ. Kiểm tra mạng rồi thử lại."));
    }
    const area = h("textarea", { rows: 12, autocapitalize: "sentences", spellcheck: "false", style: "width:100%;font:inherit;font-size:18px;padding:10px;" });
    const count = h("p.muted", {}, `0/${t.write_words} từ`);
    area.addEventListener("input", () => { count.textContent = `${wordsOf(area.value).length}/${t.write_words} từ`; });
    show(h("p.muted", {}, `Phần 3 · Viết (ít nhất ${t.write_words} từ, ${t.write_sentences} câu, ${t.write_connectors} từ nối)`),
      h("p", { style: "font-size:20px;" }, exam.writing.prompt), area, count,
      h("button.primary", { type: "button", onclick: () => { res.write = writingReport(area.value, words, t.write_words); speaking(0, []); } }, "Nộp, sang phần nói"));
  }

  function speaking(turn, turns) {
    const result = h("div", {});
    const finishBtn = (all) => h("button.primary", { type: "button", onclick: () => finish(all) }, turn === 0 ? "Nói tiếp lượt 2" : "Xem kết quả");
    recBtn = recordButton({
      maxSecs: 60,
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const r = await retellTake({ ctx, blob, story: { retell_keys: exam.speaking.keys } });
        if (destroyed) return;
        if (r.status === "self") return result.replaceChildren(h("p", {}, "Chưa có khóa Azure: phần nói không chấm được."), finishBtn(turns));
        if (r.status === "error") return result.replaceChildren(h("p.warn", {}, r.message));
        const all = [...turns, { text: r.said, seconds: r.seconds }];
        result.replaceChildren(h("p.muted", {}, `Azure nghe được: ${r.said}`), finishBtn(all));
      },
    });
    const finish = (all) => (turn === 0 ? speaking(1, all) : done(all));
    show(h("p.muted", {}, `Phần 4 · Nói · lượt ${turn + 1}/2 (tối đa 60 giây)`), h("p", { style: "font-size:20px;" }, exam.speaking.prompt), recBtn, result,
      keyless ? h("button.secondary", { type: "button", onclick: () => done(turns) }, "Không chấm được phần nói, xem kết quả") : null);
  }

  async function done(turns) {
    const s = monologueScore(turns, exam.speaking.keys);
    const result = scoreExam5({ ...res, words: s.words, ideas: s.ideas, sentences: sentenceCount(turns.map((x) => x.text).join(" ")) }, exam);
    ctx.state = recordExam(ctx.state, result);
    await ctx.save();
    const mark = (ok) => (ok ? "✓" : "✗");
    show(
      h("h2", {}, "Kết quả"),
      h("p", {}, `${mark(result.parts.listen)} Nghe: ${Math.round(result.listening * 100)}% (mốc ${Math.round(t.listening * 100)}%)`),
      h("p", {}, `${mark(result.parts.read)} Đọc: ${Math.round(result.reading * 100)}% (mốc ${Math.round(t.reading * 100)}%), phát âm ${Math.round(result.pron)}, trôi chảy ${Math.round(result.fluency)}`),
      h("p", {}, `${mark(result.parts.write)} Viết: ${result.writeWords} từ, ${res.write.sentences} câu, ${res.write.connectors.length} từ nối, ${res.write.odd.length} chỗ có thể sai`),
      h("p", {}, `${mark(result.parts.speak)} Nói: ${result.words} từ (mốc ${t.speak_words}), ý ${Math.round(result.ideas * 100)}%, ${result.sentences} câu`),
      result.passed
        ? h("p.good", {}, "Đạt! Bạn đã hoàn thành giáo trình Đường bản xứ.")
        : h("p.warn", {}, "Chưa đạt mốc. Cứ học tiếp như cũ, làm lại sau 7 ngày."),
      h("a.primary", { href: "#/" }, "Về Hôm nay"),
    );
  }

  show(
    h("p", {}, "Bài kiểm tra mốc gồm 4 phần: nghe, đọc, viết, nói. Làm liền một lần, khoảng 40 phút."),
    keyless ? h("p.warn", {}, "Chưa có khóa Azure: phần đọc to tự chấm, phần nói không chấm được.") : null,
    h("button.primary", { type: "button", onclick: listening }, "Bắt đầu"),
  );

  return () => {
    destroyed = true;
    timer.stop();
    el.pause();
    recBtn?.cancel();
    ctx.save().catch(() => {});
  };
}
