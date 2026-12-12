// Sound and prosody lesson view: mouth diagrams, example audio, ear quiz, prosody visuals, and active timer.
import { sideSvg, frontSvg } from "../../data/js/mouth_draw.mjs";
import { lessonContent } from "../cards.js";
import { completeSoundLesson, localDate } from "../plan.js";
import { ActiveTimer } from "../timer.js";
import { h } from "../ui.js";

const PROSODY_TITLE_VI = {
  stress: "Trọng âm",
  schwa: "Âm ơ lướt",
  linking: "Nối âm",
  intonation: "Ngữ điệu",
};

function phraseSlug(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[.,?!'’]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function buildProsodyVisual(kind, mark) {
  const row = h("div", {
    style:
      "display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:36px;margin:8px 0;",
  });

  if (kind === "stress") {
    const syllables = String(mark || "")
      .trim()
      .split(/[\s-]+/)
      .filter(Boolean);
    for (const syl of syllables) {
      const stressed = /[A-Z]/.test(syl) && syl === syl.toUpperCase();
      row.append(
        h("span", {
          style: stressed
            ? "display:inline-block;width:20px;height:20px;border-radius:50%;background:var(--accent);"
            : "display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--muted);",
        }),
      );
    }
    return row;
  }

  if (kind === "schwa") {
    const words = String(mark || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    for (const token of words) {
      const reduced = token.startsWith("[") && token.endsWith("]");
      row.append(
        h("span", {
          style: reduced
            ? "display:inline-block;width:18px;height:10px;border-radius:4px;background:var(--muted);opacity:0.45;"
            : "display:inline-block;width:32px;height:18px;border-radius:6px;background:var(--accent);",
        }),
      );
    }
    return row;
  }

  if (kind === "linking") {
    const groups = String(mark || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    groups.forEach((group, gIdx) => {
      const linked = group.split("‿").filter(Boolean);
      const groupEl = h("span", {
        style: `display:inline-flex;align-items:center;gap:4px;${gIdx < groups.length - 1 ? "margin-right:8px;" : ""}`,
      });
      linked.forEach((_, wIdx) => {
        groupEl.append(
          h("span", {
            style:
              "display:inline-block;width:28px;height:16px;border-radius:6px;background:var(--accent);",
          }),
        );
        if (wIdx < linked.length - 1) {
          groupEl.append(
            h(
              "span",
              { style: "color:var(--warn);font-size:20px;line-height:1;" },
              "‿",
            ),
          );
        }
      });
      row.append(groupEl);
    });
    return row;
  }

  if (kind === "intonation") {
    const arrow = String(mark || "").trim() === "up" ? "↗" : "↘";
    row.append(
      h(
        "span",
        { style: "font-size:36px;font-weight:700;color:var(--accent);line-height:1;" },
        arrow,
      ),
    );
    return row;
  }

  return row;
}

export function render(ctx, root) {
  const content = lessonContent(
    ctx.data.sounds,
    ctx.data.sequence,
    ctx.data.prosody,
    ctx.state.lessonDay,
    ctx.state,
  );

  let destroyed = false;
  let slowMode = false;
  let audio = null;
  let playSeq = 0;
  let cancelPlay = null;
  const activeRafs = new Set();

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

  function playSrc(src) {
    stopAudio();
    const seq = playSeq;
    const el = getAudio();
    el.src = src;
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

  function play(word, slow = slowMode) {
    const src =
      "data/s1/media/audio/" +
      String(word).toLowerCase() +
      (slow ? "-slow" : "") +
      ".mp3";
    return playSrc(src);
  }

  function playPhrase(text, slow = slowMode) {
    const src =
      "data/s1/media/audio/p-" +
      phraseSlug(text) +
      (slow ? "-slow" : "") +
      ".mp3";
    return playSrc(src);
  }

  function iconFor(word) {
    return ctx.data.icons?.[String(word || "").toLowerCase()] || null;
  }

  async function finishLesson() {
    ctx.state = completeSoundLesson(ctx.state, localDate());
    await ctx.save();
    ctx.go("#/");
  }

  let lastSavedAt = Date.now();
  const timer = new ActiveTimer("sounds", (_, s) => {
    const key = localDate();
    if (!ctx.state.secs) ctx.state.secs = {};
    if (!ctx.state.secs[key]) ctx.state.secs[key] = {};
    ctx.state.secs[key].sounds = (ctx.state.secs[key].sounds || 0) + s;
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
    h("h1", {}, "Âm và khẩu hình"),
    h("span", {}),
  );

  const doneBanner =
    ctx.state.soundsDoneOn === localDate()
      ? h(
          "section.card",
          {},
          h("p.good", {}, "Hôm nay đã xong bài âm. Có thể ôn lại bên dưới."),
        )
      : null;

  const slowBtn = h(
    "button.secondary",
    {
      type: "button",
      onclick: () => {
        slowMode = !slowMode;
        slowBtn.textContent = `Đọc chậm: ${slowMode ? "bật" : "tắt"}`;
      },
    },
    "Đọc chậm: tắt",
  );

  function buildSoundCard(sound, isReview) {
    const entry = ctx.data.mouth?.[sound.ipa] || null;
    const sideBox = h("div", { style: "flex:1;min-width:0;" });
    const frontBox = h("div", { style: "flex:1;min-width:0;" });
    let cardRaf = null;

    const renderMouth = (t) => {
      sideBox.innerHTML = sideSvg(entry, t, "");
      frontBox.innerHTML = frontSvg(entry, t, "");
    };

    if (entry) {
      renderMouth(1);
    }

    const animateMouth = () => {
      if (!entry) return;
      if (cardRaf !== null) {
        cancelAnimationFrame(cardRaf);
        activeRafs.delete(cardRaf);
        cardRaf = null;
      }
      const duration = 1200;
      const startTime = performance.now();
      const step = (now) => {
        if (destroyed) return;
        const t = Math.min(1, (now - startTime) / duration);
        renderMouth(t);
        if (t < 1) {
          cardRaf = requestAnimationFrame(step);
          activeRafs.add(cardRaf);
        } else {
          if (cardRaf !== null) activeRafs.delete(cardRaf);
          cardRaf = null;
        }
      };
      renderMouth(0);
      cardRaf = requestAnimationFrame(step);
      activeRafs.add(cardRaf);
    };

    const mouthSection = entry
      ? h(
          "div",
          {},
          h(
            "div",
            { style: "display:flex;gap:8px;align-items:center;margin:8px 0;" },
            sideBox,
            frontBox,
          ),
          h(
            "button.secondary",
            { type: "button", onclick: animateMouth },
            "Xem khẩu hình",
          ),
        )
      : null;

    const examplesGrid = h(
      "div",
      {
        style:
          "display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;margin-top:10px;",
      },
      ...(sound.examples || []).map((ex) => {
        const icon = iconFor(ex.word);
        const btnContent = icon
          ? h("img", {
              src: `data/s1/media/icons/${icon.file}`,
              alt: ex.picture_vi || "",
              style: "width:44px;height:44px;display:block;",
            })
          : h("span", { style: "font-size:14px;" }, ex.picture_vi || "");

        const playBtn = h(
          "button",
          {
            type: "button",
            style: "width:100%;min-height:64px;padding:8px;",
            onclick: () => {
              play(ex.word, slowMode);
            },
          },
          btnContent,
        );

        const revealBtn = h(
          "button",
          {
            type: "button",
            style: "min-height:32px;padding:4px 10px;font-size:13px;",
            onclick: () => {
              revealBtn.replaceWith(
                h(
                  "span.muted",
                  { style: "font-size:14px;font-weight:600;padding:4px 0;" },
                  ex.word,
                ),
              );
            },
          },
          "chữ",
        );

        return h(
          "div",
          {
            style: "display:flex;flex-direction:column;align-items:center;gap:6px;",
          },
          playBtn,
          revealBtn,
        );
      }),
    );

    return h(
      "section.card",
      {},
      h("h2", {}, isReview ? `Ôn: ${sound.name_vi}` : sound.name_vi),
      h("p.lookup", {}, `Ký hiệu tra cứu: /${sound.ipa}/`),
      mouthSection,
      sound.tip_vi ? h("p", {}, sound.tip_vi) : null,
      sound.avoid_vi ? h("p.muted", {}, `Tránh: ${sound.avoid_vi}`) : null,
      examplesGrid,
    );
  }

  const soundCards = [
    ...(content.newSounds || []).map((s) => buildSoundCard(s, false)),
    ...(content.reviewSounds || []).map((s) => buildSoundCard(s, true)),
  ];

  let earSection = null;
  if (content.pairs && content.pairs.length > 0) {
    const pairs = content.pairs;
    let pairIdx = 0;
    let rightCount = 0;

    const quizBody = h("div", {});

    const renderPair = () => {
      if (pairIdx >= pairs.length) {
        quizBody.replaceChildren(
          h("p", {}, `Đúng ${rightCount}/${pairs.length}`),
          h(
            "button.primary",
            {
              type: "button",
              onclick: finishLesson,
            },
            "Xong bài hôm nay",
          ),
        );
        return;
      }

      const pair = pairs[pairIdx];
      const choices = [pair.target, pair.other];
      const chosen = Math.random() < 0.5 ? pair.target : pair.other;
      const icon1 = iconFor(choices[0]);
      const icon2 = iconFor(choices[1]);
      const useIcons = Boolean(icon1 && icon2);

      let answered = false;
      const feedbackEl = h("div", { style: "margin-top:10px;" });

      const choiceButtons = choices.map((word, idx) => {
        const icon = idx === 0 ? icon1 : icon2;
        const labelNode = useIcons
          ? h("img", {
              src: `data/s1/media/icons/${icon.file}`,
              alt: "",
              style: "width:48px;height:48px;display:block;",
            })
          : String(idx + 1);

        return h(
          "button",
          {
            type: "button",
            style: "flex:1;min-height:68px;font-size:20px;font-weight:700;",
            onclick: () => {
              if (answered) return;
              answered = true;
              for (const b of choiceButtons) b.disabled = true;

              const isCorrect = word === chosen;
              if (isCorrect) rightCount += 1;

              if (!ctx.state.ear) ctx.state.ear = {};
              const prev = ctx.state.ear[pair.ipa] || { right: 0, wrong: 0 };
              ctx.state.ear[pair.ipa] = {
                right: prev.right + (isCorrect ? 1 : 0),
                wrong: prev.wrong + (isCorrect ? 0 : 1),
              };
              ctx.save().catch(() => {});

              const isLast = pairIdx === pairs.length - 1;
              feedbackEl.replaceChildren(...[
                h("p", { class: isCorrect ? "good" : "bad" }, isCorrect ? "Đúng" : "Chưa đúng"),
                isCorrect ? null : h("p.muted", {}, `1: ${choices[0]}  •  2: ${choices[1]}`),
                h(
                  "button.primary",
                  {
                    type: "button",
                    onclick: () => {
                      pairIdx += 1;
                      renderPair();
                    },
                  },
                  isLast ? "Xem kết quả" : "Câu tiếp",
                ),
              ].filter(Boolean));
            },
          },
          labelNode,
        );
      });

      const listenBothBtn = !useIcons
        ? h(
            "button.secondary",
            {
              type: "button",
              onclick: async () => {
                const ok = await play(choices[0], slowMode);
                if (ok && !destroyed) {
                  await play(choices[1], slowMode);
                }
              },
            },
            "Nghe lại hai từ",
          )
        : null;

      const playChosenBtn = h(
        "button.primary",
        {
          type: "button",
          onclick: () => {
            play(chosen, slowMode);
          },
        },
        "Nghe",
      );

      quizBody.replaceChildren(
        ...[
          h("p.muted", {}, `Câu ${pairIdx + 1}/${pairs.length}`),
          listenBothBtn,
          playChosenBtn,
          h(
            "div",
            { style: "display:flex;gap:10px;margin-top:10px;" },
            ...choiceButtons,
          ),
          feedbackEl,
        ].filter(Boolean),
      );
    };

    renderPair();
    earSection = h("section.card", {}, h("h2", {}, "Nghe và chọn"), quizBody);
  }

  let prosodySection = null;
  if (content.prosodyItems && content.prosodyItems.length > 0) {
    const groups = [];
    const byKind = new Map();
    for (const item of content.prosodyItems) {
      const kind = item.kind || "stress";
      if (!byKind.has(kind)) {
        const list = [];
        byKind.set(kind, list);
        groups.push({ kind, items: list });
      }
      byKind.get(kind).push(item);
    }

    const sectionKids = [];
    for (const group of groups) {
      const title = PROSODY_TITLE_VI[group.kind] || "Ngữ điệu";
      sectionKids.push(h("h2", { style: "margin-top:16px;" }, title));
      for (const item of group.items) {
        const revealBtn = h(
          "button",
          {
            type: "button",
            style: "min-height:32px;padding:4px 10px;font-size:13px;margin-top:6px;",
            onclick: () => {
              revealBtn.replaceWith(
                h("p", { style: "font-weight:600;margin-top:6px;" }, item.text),
              );
            },
          },
          "chữ",
        );

        sectionKids.push(
          h(
            "section.card",
            {},
            buildProsodyVisual(group.kind, item.mark),
            h(
              "div",
              { style: "display:flex;gap:8px;margin:8px 0;" },
              h(
                "button",
                {
                  type: "button",
                  style: "flex:1;",
                  onclick: () => {
                    playPhrase(item.text, false);
                  },
                },
                "Nghe",
              ),
              h(
                "button",
                {
                  type: "button",
                  style: "flex:1;",
                  onclick: () => {
                    playPhrase(item.text, true);
                  },
                },
                "Nghe chậm",
              ),
            ),
            item.note_vi ? h("p.muted", {}, item.note_vi) : null,
            revealBtn,
          ),
        );
      }
    }

    prosodySection = h("div", {}, ...sectionKids);
  }

  const prosodyDoneBtn =
    (!content.pairs || content.pairs.length === 0) &&
    content.prosodyItems &&
    content.prosodyItems.length > 0
      ? h(
          "section.card",
          {},
          h(
            "button.primary",
            {
              type: "button",
              onclick: finishLesson,
            },
            "Xong bài hôm nay",
          ),
        )
      : null;

  root.append(
    ...[
      topBar,
      doneBanner,
      slowBtn,
      ...soundCards,
      earSection,
      prosodySection,
      prosodyDoneBtn,
    ].filter(Boolean),
  );

  return () => {
    destroyed = true;
    for (const id of activeRafs) {
      cancelAnimationFrame(id);
    }
    activeRafs.clear();
    timer.stop();
    stopAudio();
    ctx.save().catch(() => {});
  };
}
