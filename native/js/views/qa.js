// Stage 2 speaking: hear a question with a picture, answer aloud; Azure hears it, the meaning decides right or wrong.
import { scoreTake } from "../pron.js";
import { qaForDay, judgeTake } from "../qa.js";
import { S2_MEDIA, makePlayer, activityTimer, recordButton, emojiIcons } from "../kit.js";
import { h } from "../ui.js";

const audio = (name) => `${S2_MEDIA}/audio/${name}.mp3`;

// Shows the verdict for one take. Exported for the exit test, which judges answers the same way.
export async function answerTake({ ctx, blob, item }) {
  if (!ctx.state.settings?.azureKey) return { status: "self", message: null };
  const res = await scoreTake({ state: ctx.state, blob, referenceText: item.model });
  ctx.state = res.state;
  await ctx.save();
  if (!res.parsed) {
    // No recognition at all (silence, NoMatch) is not a wrong answer.
    const unheard = !res.messageVi || res.messageVi.includes("không nghe ra");
    return { status: unheard ? "unheard" : "error", message: res.messageVi };
  }
  const verdict = judgeTake(res.parsed, item);
  return { status: verdict.status, score: res.parsed.overall?.total, message: null, text: res.parsed.text };
}

export function verdictNode(v, onSelf) {
  if (v.status === "right") return h("p.good", { style: "font-size:24px;font-weight:800;text-align:center;" }, `✓ ${v.score != null ? Math.round(v.score) : ""}`);
  if (v.status === "wrong") return h("p.bad", { style: "font-size:24px;font-weight:800;text-align:center;" }, "✗ Nghe câu mẫu rồi thử lại");
  if (v.status === "unheard") return h("p.warn", {}, "Azure không nghe ra. Nói to, rõ hơn rồi ghi lại.");
  if (v.status === "self") {
    return h("div", {},
      h("p", {}, "Chưa có khóa Azure. Nghe câu mẫu rồi tự chấm: bạn trả lời đúng ý không?"),
      h("div.btnrow", {},
        h("button", { type: "button", onclick: () => onSelf(true) }, "Đúng"),
        h("button", { type: "button", onclick: () => onSelf(false) }, "Sai"),
      ),
    );
  }
  return h("p.warn", {}, v.message || "Có lỗi. Thử lại.");
}

export function render(ctx, root) {
  const s2 = ctx.data.s2;
  const items = qaForDay(s2.qa, ctx.state.lessonDay).slice(0, 20);
  const player = makePlayer();
  const timer = activityTimer(ctx, "speak");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;

  root.append(h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Hỏi đáp"), h("span", {})), stageEl);

  function showItem(idx) {
    const it = items[idx];
    const result = h("div", {});
    const playQ = () => player.play(audio(`q-${it.id}`));
    const modelBtn = h("button", { type: "button", onclick: () => player.play(audio(`a-${it.id}`)) }, "Nghe câu mẫu");
    recBtn = recordButton({
      onStart: () => player.stop(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const v = await answerTake({ ctx, blob, item: it });
        if (destroyed) return;
        if (v.status === "wrong" || v.status === "self") player.play(audio(`a-${it.id}`));
        result.replaceChildren(verdictNode(v, (ok) => result.replaceChildren(verdictNode({ status: ok ? "right" : "wrong" }))));
      },
    });
    stageEl.replaceChildren(h("section.card", {},
      h("p.muted", {}, `Câu ${idx + 1}/${items.length}`),
      emojiIcons(s2.icons, it.emoji),
      h("div.btnrow", {}, h("button", { type: "button", onclick: playQ }, "Nghe câu hỏi"), modelBtn),
      recBtn,
      result,
      h("div.btnrow", { style: "margin-top:14px;" },
        h("button", { type: "button", disabled: idx === 0, onclick: () => showItem(idx - 1) }, "Trước"),
        h("button", { type: "button", onclick: () => (idx + 1 < items.length ? showItem(idx + 1) : ctx.go("#/")) }, idx + 1 < items.length ? "Sau" : "Xong"),
      ),
    ));
    playQ();
  }

  if (items.length === 0) stageEl.append(h("section.card", {}, h("p", {}, "Chưa có câu hỏi.")));
  else showItem(0);

  return () => {
    destroyed = true;
    timer.stop();
    player.stop();
    recBtn?.cancel();
    ctx.save().catch(() => {});
  };
}
