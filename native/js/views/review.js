// Flashcard review view: icon front, auto-played word audio, mouth diagram back, SM-2 grading, and active timer.
import { sideSvg } from "../../data/js/mouth_draw.mjs";
import { grade, newCard } from "../../../js/srs.js";
import { reviewQueue } from "../queue.js";
import { findItem } from "../words.js";
import { findStoryCard } from "../phonics.js";
import { S2_MEDIA, emojiIcons, revealGloss, mediaForStory } from "../kit.js";
import { localDate } from "../plan.js";
import { ActiveTimer } from "../timer.js";
import { h } from "../ui.js";

export function render(ctx, root) {
  const queue = reviewQueue(ctx.state, ctx.data);

  const wordMeta = new Map();
  for (const sound of ctx.data.sounds || []) {
    for (const ex of sound.examples || []) {
      const key = String(ex.word).toLowerCase();
      if (!wordMeta.has(key)) {
        wordMeta.set(key, { sound, example: ex });
      }
    }
  }

  let audio = null;
  let playSeq = 0;
  let cancelPlay = null;

  function getAudio() {
    if (!audio) audio = new Audio();
    return audio;
  }

  function stopAudio() {
    playSeq += 1;
    if (cancelPlay) {
      const fn = cancelPlay;
      cancelPlay = null;
      fn();
    }
    if (audio) {
      audio.pause();
    }
  }

  function playWord(word) {
    stopAudio();
    const seq = playSeq;
    const el = getAudio();
    // Stage 2 cards ("w:<id>") use stage 2 audio; "w:<id>:e" is the example sentence.
    const w = String(word).match(/^w:([^:]+)(:e)?$/);
    // Stage 3 sentence cards ("s:<story>:<n>") play c-<story>-<n>.
    const s = String(word).match(/^s:(.+):(\d+)$/);
    el.src = w
      ? `${S2_MEDIA}/audio/${w[2] ? "e" : "w"}-${w[1]}.mp3`
      : s
        ? `${mediaForStory(s[1])}/audio/c-${s[1]}-${s[2]}.mp3`
        : `data/s1/media/audio/${String(word).toLowerCase()}.mp3`;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (completed) => {
        if (settled) return;
        settled = true;
        el.removeEventListener("ended", onEnded);
        el.removeEventListener("error", onError);
        if (cancelPlay === onCancel) cancelPlay = null;
        resolve(completed);
      };
      const onEnded = () => finish(seq === playSeq);
      const onError = () => finish(false);
      const onCancel = () => finish(false);
      cancelPlay = onCancel;
      el.addEventListener("ended", onEnded);
      el.addEventListener("error", onError);
      const p = el.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => finish(false));
      }
    });
  }

  function iconFor(word) {
    return ctx.data.icons?.[String(word || "").toLowerCase()] || null;
  }

  let lastSavedAt = Date.now();
  const timer = new ActiveTimer("review", (_, s) => {
    const key = localDate();
    if (!ctx.state.secs) ctx.state.secs = {};
    if (!ctx.state.secs[key]) ctx.state.secs[key] = {};
    ctx.state.secs[key].review = (ctx.state.secs[key].review || 0) + s;
    const now = Date.now();
    if (now - lastSavedAt >= 30_000) {
      lastSavedAt = now;
      ctx.save().catch(() => {});
    }
  });
  timer.start();

  const topBar = h(
    "div.top",
    {},
    h("a", { href: "#/" }, "← Hôm nay"),
    h("h1", {}, "Ôn thẻ"),
    h("span", {}),
  );

  const stageEl = h("div", {});

  if (queue.length === 0) {
    stageEl.append(
      h(
        "section.card",
        {},
        h("p", {}, "Hôm nay hết thẻ cần ôn."),
        h("a.primary", { href: "#/" }, "Về Hôm nay"),
      ),
    );
  } else {
    let idx = 0;

    const showCard = () => {
      if (idx >= queue.length) {
        stopAudio();
        stageEl.replaceChildren(
          h(
            "section.card",
            {},
            h("p.good", {}, "Xong phần ôn hôm nay"),
            h("a.primary", { href: "#/" }, "Về Hôm nay"),
          ),
        );
        return;
      }

      const id = queue[idx];
      if (id.startsWith("w:")) {
        showWordCard(id);
        return;
      }
      if (id.startsWith("s:")) {
        showSentenceCard(id);
        return;
      }
      const meta = wordMeta.get(id) || null;
      const sound = meta?.sound || null;
      const example = meta?.example || null;
      const icon = iconFor(id);

      const frontVisual = icon
        ? h("img", {
            src: `data/s1/media/icons/${icon.file}`,
            alt: example?.picture_vi || "",
            style: "width:96px;height:96px;display:block;margin:12px auto;",
          })
        : h(
            "p",
            { style: "text-align:center;font-size:19px;margin:20px 0;" },
            example?.picture_vi || "",
          );

      const backBox = h("div", {});

      const flipBtn = h(
        "button.primary",
        {
          type: "button",
          onclick: () => {
            flipBtn.remove();

            const mouthEntry = sound?.ipa ? ctx.data.mouth?.[sound.ipa] || null : null;
            let mouthBox = null;
            if (mouthEntry) {
              mouthBox = h("div", {
                style: "max-width:220px;margin:10px auto;",
              });
              mouthBox.innerHTML = sideSvg(mouthEntry, 1, "");
            }

            const revealBtn = h(
              "button",
              {
                type: "button",
                style: "min-height:32px;padding:4px 12px;font-size:14px;margin:6px 0;",
                onclick: () => {
                  revealBtn.replaceWith(
                    h(
                      "p",
                      { style: "font-weight:700;font-size:18px;margin:6px 0;" },
                      example?.word || id,
                    ),
                  );
                },
              },
              "chữ",
            );

            const rate = (rating) => {
              if (!ctx.state.cards) ctx.state.cards = {};
              ctx.state.cards[id] = grade(
                ctx.state.cards[id] || newCard(id),
                rating,
                Date.now(),
              );
              ctx.save().catch(() => {});
              idx += 1;
              showCard();
            };

            const rateRow = h(
              "div",
              { style: "display:flex;gap:8px;margin-top:12px;" },
              h(
                "button",
                {
                  type: "button",
                  style: "flex:1;border-color:var(--bad);color:var(--bad);",
                  onclick: () => rate("again"),
                },
                "Quên",
              ),
              h(
                "button",
                {
                  type: "button",
                  style: "flex:1;border-color:var(--warn);color:var(--warn);",
                  onclick: () => rate("hard"),
                },
                "Khó",
              ),
              h(
                "button",
                {
                  type: "button",
                  style: "flex:1;border-color:var(--accent);color:var(--accent);",
                  onclick: () => rate("good"),
                },
                "Nhớ",
              ),
            );

            backBox.replaceChildren(
              ...[
                mouthBox,
                sound?.name_vi
                  ? h("p", { style: "text-align:center;font-weight:700;" }, sound.name_vi)
                  : null,
                h("div", { style: "text-align:center;" }, revealBtn),
                rateRow,
              ].filter(Boolean),
            );
          },
        },
        "Lật thẻ",
      );

      stageEl.replaceChildren(
        h(
          "section.card",
          {},
          h("p.muted", {}, `Thẻ ${idx + 1}/${queue.length}`),
          frontVisual,
          h(
            "button.secondary",
            {
              type: "button",
              onclick: () => {
                playWord(id);
              },
            },
            "Nghe lại",
          ),
          flipBtn,
          backBox,
        ),
      );

      playWord(id);
    };

    function rateCard(id, rating) {
      if (!ctx.state.cards) ctx.state.cards = {};
      ctx.state.cards[id] = grade(ctx.state.cards[id] || newCard(id), rating, Date.now());
      ctx.save().catch(() => {});
      idx += 1;
      showCard();
    }

    function rateRow(id) {
      return h("div.btnrow", { style: "margin-top:12px;" },
        h("button", { type: "button", style: "border-color:var(--bad);color:var(--bad);", onclick: () => rateCard(id, "again") }, "Quên"),
        h("button", { type: "button", style: "border-color:var(--warn);color:var(--warn);", onclick: () => rateCard(id, "hard") }, "Khó"),
        h("button", { type: "button", style: "border-color:var(--accent);color:var(--accent);", onclick: () => rateCard(id, "good") }, "Nhớ"),
      );
    }

    // Stage 3 sentence card: the sentence in letters with its new word marked, read aloud; the back shows the word's picture.
    function showSentenceCard(id) {
      const sd = String(id).includes("s4-") ? ctx.data.s4 : ctx.data.s3;
      const found = sd ? findStoryCard(sd.stories, id) : null;
      if (!found) {
        idx += 1;
        showCard();
        return;
      }
      const { card } = found;
      const target = String(card.word || "").toLowerCase();
      const sentence = h("p", { style: "font-size:24px;line-height:1.5;text-align:center;margin:16px 0;" },
        ...String(card.text).split(/(\s+)/).map((part) => {
          const bare = part.toLowerCase().replace(/[^a-z']/g, "");
          return bare && bare === target ? h("mark", {}, part) : part;
        }));
      const backBox = h("div", {});
      const flipBtn = h("button.primary", {
        type: "button",
        onclick: () => {
          flipBtn.remove();
          backBox.replaceChildren(emojiIcons(sd.icons, card.emoji, 96, mediaForStory(id)), rateRow(id));
        },
      }, "Lật thẻ");
      stageEl.replaceChildren(h("section.card", {},
        h("p.muted", {}, `Thẻ ${idx + 1}/${queue.length}`),
        sentence,
        h("button.secondary", { type: "button", onclick: () => playWord(id) }, "Nghe câu"),
        flipBtn,
        backBox,
      ));
      playWord(id);
    }

    // Stage 2 word card: picture and sound in front; the back adds the example sentence and a hidden meaning.
    function showWordCard(id) {
      const item = findItem(ctx.data.s2.words, id);
      const rate = (rating) => {
        if (!ctx.state.cards) ctx.state.cards = {};
        ctx.state.cards[id] = grade(ctx.state.cards[id] || newCard(id), rating, Date.now());
        ctx.save().catch(() => {});
        idx += 1;
        showCard();
      };
      if (!item) {
        idx += 1;
        showCard();
        return;
      }
      const backBox = h("div", {});
      const flipBtn = h("button.primary", {
        type: "button",
        onclick: () => {
          flipBtn.remove();
          playWord(`${id}:e`);
          backBox.replaceChildren(
            h("button.secondary", { type: "button", onclick: () => playWord(`${id}:e`) }, "Nghe câu"),
            revealGloss(item.gloss_vi),
            h("div.btnrow", { style: "margin-top:12px;" },
              h("button", { type: "button", style: "border-color:var(--bad);color:var(--bad);", onclick: () => rate("again") }, "Quên"),
              h("button", { type: "button", style: "border-color:var(--warn);color:var(--warn);", onclick: () => rate("hard") }, "Khó"),
              h("button", { type: "button", style: "border-color:var(--accent);color:var(--accent);", onclick: () => rate("good") }, "Nhớ"),
            ),
          );
        },
      }, "Lật thẻ");
      stageEl.replaceChildren(h("section.card", {},
        h("p.muted", {}, `Thẻ ${idx + 1}/${queue.length}`),
        emojiIcons(ctx.data.s2.icons, item.emoji),
        h("button.secondary", { type: "button", onclick: () => playWord(id) }, "Nghe lại"),
        flipBtn,
        backBox,
      ));
      playWord(id);
    }

    showCard();
  }

  root.append(...[topBar, stageEl].filter(Boolean));

  return () => {
    timer.stop();
    stopAudio();
    ctx.save().catch(() => {});
  };
}
