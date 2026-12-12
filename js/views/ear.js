// Listening drill (#/ear or #/ear/<sound>): hear one word of a minimal pair, pick which one it was.
import { h } from "../ui.js";
import { SOUNDS, earRounds } from "../mouth.js";
import { weakSounds } from "../feedback.js";
import { playWord } from "./sounds.js";

const ROUNDS = 10;

export async function render(ctx, root, focus) {
  let only = null;
  try { only = focus ? decodeURIComponent(focus) : null; } catch { only = null; }
  if (only && !SOUNDS[only]?.pairs.length) only = null;
  const title = only ? `Luyện tai âm /${only}/` : "Luyện tai";
  const body = h("section.card");
  root.append(
    h("header.top", {}, h("a", { href: "#/sounds" }, "← Khẩu hình"), h("span.muted", {}, title)),
    h("h2", {}, title),
    h("p.muted", {}, "Nghe một từ rồi chọn đúng từ bạn nghe. Nghe ra được thì mới nói đúng được."),
    body,
  );
  start();

  function start() {
    const rounds = earRounds({ only, weak: weakSounds(ctx.state.soundStats), n: ROUNDS });
    const missed = [];
    let i = 0, right = 0;

    const show = () => {
      const r = rounds[i];
      const verdict = h("div");
      let answered = false;
      const next = h("button.primary", {
        disabled: true,
        onclick: () => (++i < rounds.length ? show() : end()),
      }, i < rounds.length - 1 ? "TIẾP" : "XEM KẾT QUẢ");
      const choices = r.order.map((w) => h("button.option", {
        onclick: async () => {
          if (answered) return;
          answered = true;
          const ok = w === r.word;
          if (ok) right++;
          else missed.push(r);
          choices.forEach((b, k) => {
            b.disabled = true;
            if (r.order[k] === r.word) b.classList.add("right");
            else if (b === choices[r.order.indexOf(w)]) b.classList.add("wrong");
          });
          verdict.replaceChildren(
            h("p", { class: ok ? "good" : "bad" }, ok ? `Đúng rồi: "${r.word}"` : `Chưa đúng. Từ đọc là "${r.word}".`),
            h("p.muted", {}, `Âm /${r.id}/: ${SOUNDS[r.id].tip}`),
            h("div.row", {}, ...r.pair.map((p) => h("button", { onclick: () => playWord(p) }, `🔊 ${p}`))),
          );
          next.disabled = false;
          if (!ok) { await playWord(r.word); }
        },
      }, w));
      body.replaceChildren(
        h("p.muted", {}, `Câu ${i + 1}/${rounds.length} · đúng ${right}`),
        h("p.en", {}, "Bạn nghe thấy từ nào?"),
        h("div.row", {},
          h("button", { onclick: () => playWord(r.word) }, "🔁 Nghe lại"),
          h("button", { onclick: () => playWord(r.word, true) }, "🐢 Chậm")),
        h("div.options", {}, ...choices),
        verdict,
        next,
      );
      playWord(r.word);
    };

    const end = () => {
      const pct = Math.round((right / rounds.length) * 100);
      const ids = [...new Set(missed.map((m) => m.id))];
      const pairs = [...new Map(missed.map((m) => [m.pair.join("|"), m])).values()];
      body.replaceChildren(
        h("p.score", {}, h(`b.${pct >= 80 ? "good" : pct >= 50 ? "warn" : "bad"}`, {}, `${right}/${rounds.length}`), " câu đúng"),
        h("p", {}, pct >= 80 ? "Tai bạn phân biệt khá tốt rồi." : pct >= 50 ? "Khá rồi, nghe lại các cặp sai vài lần nữa." : "Các âm này còn khó nghe. Luyện chậm từng cặp rồi làm lại."),
        missed.length ? h("p.muted", {}, "Cặp bạn nghe nhầm:") : null,
        pairs.length ? h("div.pairs", {}, ...pairs.map((m) => h("button.pair", {
          onclick: async () => { if (await playWord(m.pair[0])) { await new Promise((ok) => setTimeout(ok, 500)); await playWord(m.pair[1]); } },
        }, h("b", {}, m.pair[0]), " ⇄ ", m.pair[1], h("span.muted", {}, ` /${m.id}/`)))) : null,
        ids.length ? h("div.row", {}, ...ids.map((id) => h("a.earlink", { href: `#/sounds/${encodeURIComponent(id)}` }, `👄 Khẩu hình /${id}/`))) : null,
        h("button.primary", { onclick: start }, "LÀM LẠI"),
      );
    };

    if (!rounds.length) {
      body.replaceChildren(h("p", {}, "Âm này chưa có bài luyện tai."));
      return;
    }
    show();
  }
}
