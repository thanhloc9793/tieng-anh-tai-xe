// Result cards for the speech checker and typed answers.
import { h } from "../ui.js";
import { verdict } from "../feedback.js";
import { soundChips } from "./sounds.js";

const LABEL = { ok: "đúng", missing: "thiếu", dropFinal: "thiếu âm cuối", close: "gần đúng", wrong: "sai", misspelled: "sai chính tả" };

function wordLine(words, extra) {
  return h("p.diff", {},
    ...words.map((w) => h(`span.${w.status === "ok" ? "good" : w.credit ? "warn" : "bad"}`, { title: LABEL[w.status] }, w.word)),
    ...extra.map((e) => h("span.muted", { title: "thừa" }, `+${e}`)));
}

export function speechCard(r, ipaMap, best) {
  const v = verdict(r.score);
  return h("div.result", {},
    h("p.score", {}, h(`b.${v.tone}`, {}, `${r.score}`), h("span", {}, "/100 · "), h(`span.${v.tone}`, {}, v.label)),
    wordLine(r.words, r.extra),
    r.heard ? h("p.muted", {}, `Máy nghe được: "${r.heard}"`) : null,
    h("ul.comments", {}, ...r.comments.map((c) => h("li", {}, c))),
    r.sounds.length ? soundChips(r.sounds, ipaMap, "👄 Âm nên luyện lại, chạm để xem khẩu hình:") : null,
    typeof best === "number" ? h("p.muted", {}, `Điểm cao nhất của câu này: ${best}`) : null,
    h("p.fine", {}, "Máy chấm theo những từ nó nghe ra, không chấm từng âm. Điểm chỉ để tham khảo."),
  );
}

export function typedCard(r, vi, expected) {
  return h("div.result", {},
    h("p.score", {}, r.ok ? h("b.good", {}, "Chính xác!") : h("span", {}, h(`b.${verdict(r.score).tone}`, {}, `${r.score}`), "/100")),
    wordLine(r.words, r.extra),
    r.comments.length ? h("ul.comments", {}, ...r.comments.map((c) => h("li", {}, c))) : null,
    r.tips.length ? h("ul.comments.tips", {}, ...r.tips.map((c) => h("li", {}, c))) : null,
    !r.ok && expected ? h("p", {}, "Câu đúng: ", h("b", {}, expected)) : null,
    vi ? h("p.vi", {}, vi) : null,
  );
}
