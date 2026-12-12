// Stage 3 dictation: hear a word or short sentence from today's story and type it; a wrong answer shows the right spelling with the wrong letters marked.
import { localDate } from "../plan.js";
import { contentDay, storyForDay, checkSpelling, spellingKey } from "../phonics.js";
import { makePlayer, activityTimer, readingStage } from "../kit.js";
import { h } from "../ui.js";

// The target with each letter that differs from the typed text at the same place marked.
export function diffNode(typed, target) {
  const a = spellingKey(typed);
  return h("p", { style: "font-size:28px;font-weight:700;letter-spacing:1px;" },
    ...[...target].map((ch, i) => (ch.toLowerCase() === (a[i] || "") || !/[a-z]/i.test(ch) ? ch : h("mark", {}, ch))));
}

export function render(ctx, root) {
  const { sd, media } = readingStage(ctx);
  const audio = (name) => `${media}/audio/${name}.mp3`;
  const story = storyForDay(sd.stories, contentDay(ctx.state, localDate()));
  const items = story?.dictation || [];
  const player = makePlayer();
  const timer = activityTimer(ctx, "write");
  const stageEl = h("div", {});
  root.append(h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Chính tả"), h("span", {})), stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)));

  if (items.length === 0) {
    show(h("p", {}, "Hôm nay không có bài chính tả."));
    return () => timer.stop();
  }

  function item(i, right, tries) {
    if (i >= items.length) {
      show(h("p", {}, `Viết đúng ${right}/${items.length}.`), h("a.primary", { href: "#/" }, "Về Hôm nay"));
      return;
    }
    const target = items[i];
    const src = audio(`d-${story.id}-${i}`);
    const input = h("input", { type: "text", autocapitalize: "none", autocorrect: "off", spellcheck: "false", autocomplete: "off", style: "font-size:24px;width:100%;" });
    const result = h("div", {});
    const check = () => {
      if (checkSpelling(input.value, target)) {
        result.replaceChildren(h("p.good", { style: "font-size:24px;font-weight:800;" }, "✓"));
        setTimeout(() => item(i + 1, right + (tries === 0 ? 1 : 0), 0), 700);
        return;
      }
      player.play(src);
      if (tries === 0) {
        result.replaceChildren(diffNode(input.value, target), h("p.muted", {}, "Nhìn chữ đúng, rồi gõ lại một lần."));
        input.value = "";
        tries = 1;
        input.focus();
      } else {
        result.replaceChildren(diffNode(input.value, target), h("button.primary", { type: "button", onclick: () => item(i + 1, right, 0) }, "Tiếp"));
      }
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") check(); });
    show(
      h("p.muted", {}, `Nghe rồi gõ · ${i + 1}/${items.length}`),
      h("button", { type: "button", onclick: () => player.play(src) }, "Nghe lại"),
      input,
      h("button.primary", { type: "button", onclick: check }, "Kiểm tra"),
      result,
    );
    player.play(src);
    input.focus();
  }

  item(0, 0, 0);

  return () => {
    timer.stop();
    player.stop();
    ctx.save().catch(() => {});
  };
}
