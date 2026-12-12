// Flashcard review: due cards (plus a lesson's new cards when called from a lesson).
import { h } from "../ui.js";
import { allLessons } from "../content.js";
import { dueCards, grade } from "../srs.js";
import { play } from "./lesson.js";

function phraseIndex() {
  const map = new Map();
  for (const l of allLessons()) for (const p of l.phrases) map.set(p.id, p);
  return map;
}

export async function renderReviewSession(ctx, body, { lessonId = null, onDone }) {
  const phrases = phraseIndex();
  const now = Date.now();
  const cards = Object.values(ctx.state.cards).filter((c) => phrases.has(c.id));
  const queue = dueCards(cards, now).map((c) => c.id);
  if (lessonId) for (const c of cards) if (c.id.startsWith(lessonId) && c.reps === 0 && !queue.includes(c.id)) queue.push(c.id);
  if (!queue.length) {
    body.replaceChildren(h("p", {}, "Không có thẻ nào cần ôn lúc này 👍"), h("button.primary", { onclick: onDone }, "TIẾP"));
    return;
  }
  let i = 0;
  const show = () => {
    const p = phrases.get(queue[i]);
    const back = h("div", { hidden: true },
      h("p.en", {}, p.en),
      h("p.ipa", {}, Object.entries(p.ipa || {}).map(([w, x]) => `${w} ${x}`).join(" · ")),
      h("div.row", {},
        h("button", { onclick: () => rate("again") }, "Quên"),
        h("button", { onclick: () => rate("hard") }, "Khó"),
        h("button", { onclick: () => rate("good") }, "Nhớ")));
    const reveal = h("button.primary", {
      onclick: () => { back.hidden = false; reveal.remove(); play(p.audio.normal); },
    }, "XEM ĐÁP ÁN");
    body.replaceChildren(
      h("p.muted", {}, `Thẻ ${i + 1}/${queue.length} · Nói câu tiếng Anh trước, rồi xem đáp án`),
      h("div.flashcard", {}, h("img", { src: p.image, alt: "" })),
      h("p.vi", {}, p.vi),
      reveal, back);
  };
  let rating = false; // ignore a second tap while the first is still saving
  const rate = async (r) => {
    if (rating) return;
    rating = true;
    const id = queue[i];
    ctx.state.cards[id] = grade(ctx.state.cards[id], r, Date.now());
    if (r === "again") queue.push(id);
    ctx.touchToday();
    await ctx.save();
    rating = false;
    ++i < queue.length ? show() : onDone();
  };
  show();
}

export async function render(ctx, root) {
  root.append(h("header.top", {}, h("a", { href: "#/" }, "← Trang chính"), h("span.muted", {}, "Ôn thẻ")));
  const body = h("section.card");
  root.append(body);
  await renderReviewSession(ctx, body, {
    onDone: () => body.replaceChildren(h("h2", {}, "Ôn xong 🎉"), h("button.primary", { onclick: () => ctx.go("#/") }, "VỀ TRANG CHÍNH")),
  });
}
