// Stage 5 writing: three dictation sentences from today's chapter, then the journal (days 1-4) or the book summary (day 5).
// The app checks only what it can be sure of: length, words not in the spelling list, sentences, linking words, capitals.
import { localDate } from "../plan.js";
import { contentDay, checkSpelling } from "../phonics.js";
import { activityTimer } from "../kit.js";
import { dayInfo, loadBook, loadWords, speak, canSpeak, journalMinWords, summaryMinWords, writingReport, writingPassed, suggestions, wordsOf } from "../book5.js";
import { diffNode } from "./dictation.js";
import { h } from "../ui.js";

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`fetch-${res.status}:${path}`);
  return res.json();
}
async function fetchText(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`fetch-${res.status}:${path}`);
  return res.text();
}

// Save today's piece of writing, replacing an earlier try of the same day and kind.
export function saveEntry(journal, entry) {
  return [...(journal || []).filter((e) => !(e.day === entry.day && e.kind === entry.kind)), entry];
}

export async function render(ctx, root) {
  const day = contentDay(ctx.state, localDate());
  const { unit, chapter } = dayInfo(day);
  const timer = activityTimer(ctx, "write");
  const stageEl = h("div", {});
  root.append(h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Viết"), h("span", {})), stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));
  const cleanup = () => {
    timer.stop();
    if (canSpeak()) speechSynthesis.cancel();
    ctx.save().catch(() => {});
  };

  let book, words;
  try {
    [book, words] = await Promise.all([loadBook(unit, fetchJson), loadWords(fetchText)]);
  } catch {
    show(h("p.bad", {}, "Không tải được bài. Kiểm tra mạng rồi mở lại."));
    return cleanup;
  }
  const ch = book.chapters.find((c) => c.n === chapter);
  const summary = chapter === 5;
  const kind = summary ? "summary" : "journal";
  const prompt = summary ? book.summary_prompt : book.journal[chapter - 1];
  const minWords = summary ? summaryMinWords(unit) : journalMinWords(unit);
  const items = canSpeak() ? ch.dictation || [] : [];

  function dictation(i, right, tries) {
    if (i >= items.length) return write();
    const target = items[i];
    const input = h("input", { type: "text", autocapitalize: "sentences", autocorrect: "off", spellcheck: "false", autocomplete: "off", style: "font-size:20px;width:100%;" });
    const result = h("div", {});
    const check = () => {
      if (checkSpelling(input.value, target)) {
        result.replaceChildren(h("p.good", { style: "font-size:22px;font-weight:800;" }, "✓"));
        setTimeout(() => dictation(i + 1, right + (tries === 0 ? 1 : 0), 0), 700);
        return;
      }
      speak(target, 0.85);
      if (tries === 0) {
        result.replaceChildren(diffNode(input.value, target), h("p.muted", {}, "Nhìn câu đúng, rồi gõ lại một lần."));
        input.value = "";
        tries = 1;
        input.focus();
      } else {
        result.replaceChildren(diffNode(input.value, target), h("button.primary", { type: "button", onclick: () => dictation(i + 1, right, 0) }, "Tiếp"));
      }
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") check(); });
    show(
      h("p.muted", {}, `Chính tả · nghe rồi gõ cả câu · ${i + 1}/${items.length}`),
      h("button", { type: "button", onclick: () => speak(target, 0.85) }, "Nghe lại"),
      input,
      h("button.primary", { type: "button", onclick: check }, "Kiểm tra"),
      result,
    );
    speak(target, 0.85);
    input.focus();
  }

  function write() {
    const old = (ctx.state.journal || []).find((e) => e.day === day && e.kind === kind);
    const area = h("textarea", { rows: 10, autocapitalize: "sentences", spellcheck: "false", style: "width:100%;font:inherit;font-size:18px;padding:10px;border-radius:10px;" });
    area.value = old?.text || "";
    const count = h("p.muted", {});
    const upd = () => { count.textContent = `${wordsOf(area.value).length}/${minWords} từ`; };
    area.addEventListener("input", upd);
    upd();
    const result = h("div", {});
    const submit = async () => {
      const r = writingReport(area.value, words, minWords);
      const ok = writingPassed(r, { minConnectors: summary ? 3 : 1 });
      ctx.state.journal = saveEntry(ctx.state.journal, { day, unit, chapter, kind, prompt, text: area.value, words: r.words, passed: ok, at: Date.now() });
      await ctx.save();
      const oddSet = new Set(r.odd.map((w) => w.toLowerCase()));
      result.replaceChildren(...[
        h(ok ? "p.good" : "p.warn", { style: "font-size:20px;font-weight:800;" }, ok ? "Đạt" : "Chưa đạt, sửa rồi nộp lại"),
        h("ul", {},
          h("li", {}, `${r.words} từ (cần ${minWords})`),
          h("li", {}, `${r.sentences} câu`),
          h("li", {}, `Từ nối: ${r.connectors.join(", ") || "chưa có"} (cần ${summary ? 3 : 1})`),
          h("li", {}, r.odd.length ? `Có thể sai chính tả: ${r.odd.length} từ (gạch dưới bên dưới)` : "Không thấy lỗi chính tả"),
          r.capitals ? null : h("li", {}, "Đầu câu và chữ I phải viết hoa."),
        ),
        r.odd.length ? h("p", { style: "line-height:1.8;" }, ...area.value.split(/(\s+)/).map((t) => {
          const w = t.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, "");
          if (!w || !oddSet.has(w.toLowerCase())) return t;
          const tip = suggestions(w, words);
          return h("span", { style: "text-decoration:underline wavy var(--bad);" }, t, tip.length ? h("small.muted", {}, ` (${tip.join(", ")}?)`) : null);
        })) : null,
        summary ? h("details", { open: ok }, h("summary", {}, "Bài mẫu để so"), h("p", {}, book.model_summary)) : null,
        ok ? h("a.primary", { href: "#/" }, "Về Hôm nay") : null,
      ].filter(Boolean));
    };
    show(
      h("p.muted", {}, summary ? `Tóm tắt cả sách "${book.title}" · ít nhất ${minWords} từ, 3 từ nối` : `Nhật ký · ít nhất ${minWords} từ`),
      h("p", { style: "font-size:20px;" }, prompt),
      h("p.muted", {}, "Từ nối gợi ý: because, but, so, then, after, when, first, finally, however."),
      area,
      count,
      h("button.primary", { type: "button", onclick: submit }, "Nộp bài"),
      result,
    );
  }

  if (!ch) show(h("p.bad", {}, "Không tìm thấy bài của hôm nay."));
  else dictation(0, 0, 0);
  return cleanup;
}
