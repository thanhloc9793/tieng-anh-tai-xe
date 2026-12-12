// Stage 2 words lesson: see and hear the day's items, pick the right picture, shadow them, then the unit's linked phrases.
import { completeSoundLesson, localDate } from "../plan.js";
import { scoreTake } from "../pron.js";
import { wordsForDay, itemsUpTo, pickChoices } from "../words.js";
import { S2_MEDIA, makePlayer, activityTimer, recordButton, emojiIcons, revealGloss } from "../kit.js";
import { h } from "../ui.js";

export function phraseSlug(text) {
  return String(text || "").toLowerCase().replace(/[.,?!'’]/g, "").trim().split(/\s+/).join("-");
}

const audio = (name) => `${S2_MEDIA}/audio/${name}.mp3`;

export function render(ctx, root) {
  const s2 = ctx.data.s2;
  const day = ctx.state.lessonDay;
  const items = wordsForDay(s2.words, day);
  const player = makePlayer();
  const timer = activityTimer(ctx, "sounds");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;

  root.append(
    h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Từ và cụm"), h("span", {})),
    stageEl,
  );

  if (items.length === 0) {
    stageEl.append(h("section.card", {},
      h("p", {}, "Đã học hết 150 ngày từ và cụm. Ôn thẻ, nghe tiếp, rồi làm bài kiểm tra khi đủ giờ."),
    ));
    return () => { timer.stop(); player.stop(); };
  }

  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));

  // Step 1: see and hear each item.
  function see(idx) {
    const it = items[idx];
    const playMain = () => player.playAll([audio(`w-${it.id}`), audio(`w-${it.id}`), audio(`e-${it.id}`)]);
    show(
      h("p.muted", {}, `Nghe và nhìn · ${idx + 1}/${items.length}`),
      emojiIcons(s2.icons, it.emoji),
      revealGloss(it.gloss_vi),
      h("div.btnrow", {},
        h("button", { type: "button", onclick: playMain }, "Nghe lại"),
        h("button", { type: "button", onclick: () => player.play(audio(`w-${it.id}-slow`)) }, "Nghe chậm"),
      ),
      h("button.primary", { type: "button", onclick: () => (idx + 1 < items.length ? see(idx + 1) : quiz(0, 0)) }, "Tiếp"),
    );
    playMain();
  }

  // Step 2: hear an item, pick its picture among 4.
  const order = [...items].sort(() => Math.random() - 0.5);
  const pool = itemsUpTo(s2.words, day);
  function quiz(idx, right) {
    if (idx >= order.length) return shadow(0, right);
    const it = order[idx];
    const choices = pickChoices(it, pool, 4);
    const next = h("button.primary", { type: "button", style: "display:none", onclick: () => quiz(idx + 1, right) }, "Tiếp");
    let answered = false;
    const buttons = choices.map((c) => {
      const b = h("button", {
        type: "button",
        onclick: () => {
          if (answered) return;
          answered = true;
          const ok = c.id === it.id;
          if (ok) right += 1;
          b.classList.add(ok ? "right" : "wrong");
          buttons[choices.indexOf(it)].classList.add("right");
          if (ok) setTimeout(() => !destroyed && quiz(idx + 1, right), 700);
          else {
            player.play(audio(`w-${it.id}`));
            next.style.display = "";
          }
        },
      }, emojiIcons(s2.icons, c.emoji, 64));
      return b;
    });
    show(
      h("p.muted", {}, `Nghe và chọn hình · ${idx + 1}/${order.length}`),
      h("button", { type: "button", onclick: () => player.play(audio(`w-${it.id}`)) }, "Nghe lại"),
      h("div.choices", {}, ...buttons),
      next,
    );
    player.play(audio(`w-${it.id}`));
  }

  // Step 3: shadow each item, scored by Azure when a key is set.
  function shadow(idx, right) {
    if (idx >= items.length) return linking(right);
    const it = items[idx];
    const result = h("div", {});
    recBtn = recordButton({
      onStart: () => player.stop(),
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const res = await scoreTake({ state: ctx.state, blob, referenceText: it.text });
        if (destroyed) return;
        ctx.state = res.state;
        await ctx.save();
        const total = res.parsed?.overall?.total;
        const cls = total >= 80 ? "good" : total >= 60 ? "warn" : "bad";
        result.replaceChildren(
          res.messageVi ? h("p.warn", {}, res.messageVi) : h(`p.${cls}`, { style: "font-size:28px;font-weight:800;text-align:center;" }, `${Math.round(total)}`),
        );
      },
    });
    show(
      h("p.muted", {}, `Nhại lại · ${idx + 1}/${items.length}`),
      emojiIcons(s2.icons, it.emoji),
      h("button", { type: "button", onclick: () => player.play(audio(`w-${it.id}`)) }, "Nghe mẫu"),
      recBtn,
      result,
      h("div.btnrow", {}, h("button", { type: "button", onclick: () => shadow(idx + 1, right) }, idx + 1 < items.length ? "Sau" : "Xong")),
    );
  }

  // Step 4 (last day of a unit): phrases where sounds join.
  function linking(right) {
    const unitN = Math.ceil(day / 5);
    const phrases = day % 5 === 0 ? (s2.linking?.items || []).filter((p) => p.unit === unitN) : [];
    if (phrases.length === 0) return finish(right);
    show(
      h("p.muted", {}, "Âm nối trong cụm"),
      ...phrases.map((p) => h("div", { style: "padding:8px 0;border-top:1px solid var(--line);" },
        h("p", { style: "margin:2px 0;" }, p.note_vi),
        h("div.btnrow", {},
          h("button", { type: "button", onclick: () => player.play(audio(`l-${phraseSlug(p.text)}`)) }, "Nghe"),
          h("button", { type: "button", onclick: () => player.play(audio(`l-${phraseSlug(p.text)}-slow`)) }, "Nghe chậm"),
        ),
      )),
      h("button.primary", { type: "button", onclick: () => finish(right) }, "Xong"),
    );
  }

  async function finish(right) {
    ctx.state = completeSoundLesson(ctx.state, localDate());
    await ctx.save();
    show(
      h("p", {}, `Nghe và chọn đúng ${right}/${items.length}.`),
      h("p.muted", {}, "Bài hôm nay xong. Các mục mới sẽ vào phần Ôn thẻ."),
      h("a.primary", { href: "#/" }, "Về Hôm nay"),
    );
  }

  see(0);

  return () => {
    destroyed = true;
    timer.stop();
    player.stop();
    recBtn?.cancel();
    ctx.save().catch(() => {});
  };
}
