// Stage 5 reading: the day's chapter read silently page by page (tap a word to hear it, new words show their meaning),
// one passage read aloud and scored, five comprehension questions, a new-word match, and the unit's pattern on its day.
import { completeSoundLesson, localDate } from "../plan.js";
import { scoreTake } from "../pron.js";
import { contentDay } from "../phonics.js";
import { activityTimer, recordButton } from "../kit.js";
import { dayInfo, loadBook, speak, canSpeak, baseForms } from "../book5.js";
import { patternStep, patternForDay } from "./pattern.js";
import { h } from "../ui.js";

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`fetch-${res.status}:${path}`);
  return res.json();
}

// Shuffled copy, stable for one chapter so a reload shows the same order.
function shuffled(items, seed) {
  const out = [...items];
  let x = [...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  for (let i = out.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) >>> 0;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export async function render(ctx, root) {
  const day = contentDay(ctx.state, localDate());
  const lessonDone = ctx.state.soundsDoneOn === localDate();
  const { unit, chapter } = dayInfo(day);
  const timer = activityTimer(ctx, "read");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;
  root.append(h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Đọc sách"), h("span", {})), stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));
  const cleanup = () => {
    destroyed = true;
    timer.stop();
    recBtn?.cancel();
    if (canSpeak()) speechSynthesis.cancel();
    ctx.save().catch(() => {});
  };

  let book;
  try {
    book = await loadBook(unit, fetchJson);
  } catch {
    show(h("p.bad", {}, "Không tải được sách. Kiểm tra mạng rồi mở lại."));
    return cleanup;
  }
  const ch = book.chapters.find((c) => c.n === chapter);
  // Words explained in this chapter or an earlier one of the book.
  const glossary = new Map();
  for (const c of book.chapters.filter((c) => c.n <= chapter)) for (const w of c.new_words || []) glossary.set(w.word.toLowerCase(), w.def);
  const meaningOf = (word) => {
    for (const b of baseForms(word)) if (glossary.has(b)) return glossary.get(b);
    return null;
  };
  const voice = canSpeak();

  function page(i) {
    const pg = ch.pages[i];
    const note = h("p.muted", { style: "min-height:1.5em;" });
    // One <p> per paragraph; every word can be tapped.
    const text = h("div", {}, ...pg.text.split("\n").map((para) => h("p", { style: "font-size:20px;line-height:1.7;margin:0 0 12px;" },
      ...para.split(/(\s+)/).map((t) => {
        if (/^\s*$/.test(t)) return t;
        const word = t.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, "");
        const def = word && meaningOf(word);
        return h("span", {
          style: `cursor:pointer;${def ? "text-decoration:underline dotted;" : ""}`,
          onclick: () => {
            if (voice && word) speak(word, 0.85);
            note.replaceChildren(def ? h("span", {}, h("b", {}, word), ` — ${def}`) : "");
          },
        }, t);
      }))));
    show(
      h("p.muted", {}, `${book.title} · Chương ${chapter}: ${ch.title} · Trang ${i + 1}/${ch.pages.length}`),
      text,
      note,
      h("div.btnrow", {},
        voice ? h("button", { type: "button", onclick: () => speak(pg.text) }, "Nghe trang") : null,
        i > 0 ? h("button", { type: "button", onclick: () => page(i - 1) }, "Trang trước") : null,
      ),
      h("button.primary", { type: "button", onclick: () => (i + 1 < ch.pages.length ? page(i + 1) : readAloud()) },
        i + 1 < ch.pages.length ? "Trang sau" : "Đọc xong"),
    );
    window.scrollTo(0, 0);
  }

  function readAloud() {
    if (voice) speechSynthesis.cancel();
    const result = h("div", {});
    recBtn = recordButton({
      maxSecs: 60,
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const res = await scoreTake({ state: ctx.state, blob, referenceText: ch.read_aloud });
        if (destroyed) return;
        ctx.state = res.state;
        await ctx.save();
        if (res.messageVi) return result.replaceChildren(h("p.warn", {}, res.messageVi));
        const o = res.parsed.overall;
        const weak = res.parsed.words.filter((w) => w.score < 60 || w.error === "Omission").map((w) => w.word);
        result.replaceChildren(...[
          h("p", { style: "font-size:20px;font-weight:800;text-align:center;" }, `Phát âm ${Math.round(o.total)} · Trôi chảy ${Math.round(o.fluency ?? 0)}`),
          weak.length ? h("p.muted", {}, `Đọc lại cho rõ: ${weak.join(", ")}`) : null,
        ].filter(Boolean));
      },
    });
    show(
      h("p.muted", {}, "Đọc to đoạn này (tối đa 60 giây)"),
      h("p", { style: "font-size:20px;line-height:1.7;" }, ch.read_aloud),
      voice ? h("button", { type: "button", onclick: () => speak(ch.read_aloud) }, "Nghe mẫu") : null,
      recBtn,
      result,
      h("button.primary", { type: "button", onclick: () => question(0, 0) }, "Tiếp: câu hỏi"),
    );
  }

  function question(i, right) {
    if (i >= ch.questions.length) return questionsDone(right);
    const q = ch.questions[i];
    const feedback = h("div", {});
    let answered = false;
    const buttons = q.choices.map((c, k) => h("button.secondary", {
      type: "button",
      onclick: () => {
        if (answered) return;
        answered = true;
        const ok = k === q.answer;
        buttons[k].classList.add(ok ? "good" : "bad");
        if (!ok) buttons[q.answer].classList.add("good");
        feedback.replaceChildren(
          h(ok ? "p.good" : "p.warn", {}, ok ? "Đúng." : `Đáp án: ${q.choices[q.answer]}`),
          h("button.primary", { type: "button", onclick: () => question(i + 1, right + (ok ? 1 : 0)) }, "Tiếp"),
        );
      },
    }, c));
    show(h("p.muted", {}, `Câu hỏi ${i + 1}/${ch.questions.length}`), h("p", { style: "font-size:20px;" }, q.q), ...buttons, feedback);
  }

  function questionsDone(right) {
    show(
      h(right >= 4 ? "p.good" : "p.warn", { style: "font-size:22px;font-weight:800;" }, `${right}/${ch.questions.length} câu đúng`),
      right >= 4 ? h("p", {}, "Tốt.") : h("p", {}, "Đọc lại chương để tìm các ý đã sót, rồi làm tiếp."),
      h("div.btnrow", {},
        right < 4 ? h("button", { type: "button", onclick: () => page(0) }, "Đọc lại") : null,
        h("button.primary", { type: "button", onclick: () => match() }, "Tiếp: từ mới"),
      ),
    );
  }

  // Match five of the chapter's new words with their meanings: tap a word, then its meaning.
  function match() {
    const pairs = shuffled(ch.new_words || [], ch.id).slice(0, 5);
    if (pairs.length === 0) return done();
    const defs = shuffled(pairs, ch.id + "d");
    let picked = null;
    let left = pairs.length;
    const wordBtns = pairs.map((p) => h("button.secondary", {
      type: "button",
      onclick: () => {
        wordBtns.forEach((b) => b.classList.remove("picked"));
        picked = p;
        wordBtns[pairs.indexOf(p)].classList.add("picked");
        if (voice) speak(p.word, 0.85);
      },
    }, p.word));
    const status = h("p.muted", {}, "Chạm một từ, rồi chạm nghĩa của nó.");
    const defBtns = defs.map((d) => h("button.secondary", {
      type: "button",
      style: "text-align:left;",
      onclick: (e) => {
        if (!picked) return;
        if (picked === d) {
          e.currentTarget.disabled = true;
          e.currentTarget.classList.add("good");
          const wb = wordBtns[pairs.indexOf(picked)];
          wb.disabled = true;
          wb.classList.add("good");
          picked = null;
          left -= 1;
          if (left === 0) status.replaceChildren(h("span.good", {}, "Xong phần từ mới."), " ", h("button.primary", { type: "button", onclick: done }, "Tiếp"));
        } else {
          status.textContent = "Chưa đúng, thử lại.";
        }
      },
    }, d.def));
    show(h("p.muted", {}, "Từ mới của chương"), h("div.btnrow", { style: "flex-wrap:wrap;" }, ...wordBtns), ...defBtns, status);
  }

  async function done() {
    if (!lessonDone) {
      ctx.state = completeSoundLesson(ctx.state, localDate());
      await ctx.save();
    }
    const pattern = patternForDay(ctx.data.s5?.patterns, day);
    if (pattern && !destroyed) return patternStep({ pattern, show, onDone: finished });
    finished();
  }

  function finished() {
    show(
      h("p", {}, chapter === 5 ? `Bạn đã đọc xong cả cuốn "${book.title}".` : "Đọc xong chương hôm nay. Còn thời gian thì đọc lại một lần: lần hai trôi hơn."),
      h("div.btnrow", {},
        h("button", { type: "button", onclick: () => page(0) }, "Đọc lại"),
        h("a.primary", { href: "#/" }, "Về Hôm nay"),
      ),
    );
  }

  if (!ch) show(h("p.bad", {}, "Không tìm thấy chương của hôm nay."));
  else page(0);
  return cleanup;
}
