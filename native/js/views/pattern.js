// Stage 4 "pattern you have already met": real sentences from earlier stories with the pattern marked, one Vietnamese hint, then three picks.
import { h } from "../ui.js";
import { dayIndex } from "../phonics.js";

export function patternForDay(patterns, day) {
  return (patterns?.items || []).find((p) => dayIndex(p.unit, 5) === day) || null;
}

// Marks every listed word or phrase inside the sentence.
export function markedSentence(text, marks) {
  const parts = [];
  let rest = String(text);
  const re = new RegExp(`\\b(${(marks || []).map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");
  while (marks?.length && rest) {
    const m = rest.match(re);
    if (!m) break;
    parts.push(rest.slice(0, m.index), h("mark", {}, m[0]));
    rest = rest.slice(m.index + m[0].length);
  }
  parts.push(rest);
  return h("p", { style: "font-size:20px;margin:6px 0;" }, ...parts);
}

export function patternStep({ pattern, show, onDone }) {
  show(
    h("p.muted", {}, "Mẫu câu bạn đã gặp"),
    ...pattern.examples.map((e) => markedSentence(e.text, e.marks)),
    h("p", { style: "margin-top:12px;" }, pattern.hint_vi),
    h("button.primary", { type: "button", onclick: () => pick(0, 0) }, "Thử"),
  );

  function pick(i, right) {
    const qs = pattern.quiz || [];
    if (i >= qs.length) {
      show(h("p", {}, `Đúng ${right}/${qs.length}.`), h("button.primary", { type: "button", onclick: onDone }, "Xong"));
      return;
    }
    const q = qs[i];
    let answered = false;
    const next = h("button.primary", { type: "button", style: "display:none", onclick: () => pick(i + 1, right) }, "Tiếp");
    const buttons = q.choices.map((c, k) => {
      const b = h("button", {
        type: "button",
        style: "font-size:20px;",
        onclick: () => {
          if (answered) return;
          answered = true;
          if (k === q.answer) right += 1;
          b.classList.add(k === q.answer ? "right" : "wrong");
          buttons[q.answer].classList.add("right");
          next.style.display = "";
        },
      }, c);
      return b;
    });
    show(h("p.muted", {}, `${i + 1}/${qs.length}`), h("p", { style: "font-size:22px;" }, q.text.replace("___", "_____")), h("div.choices", {}, ...buttons), next);
  }
}
