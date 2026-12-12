// Shadowing and pronunciation scoring view: model playback, recording, Azure feedback, quota banner, and active timer.
import { startRecording } from "../../../js/recorder.js";
import { lessonContent, speakItems } from "../cards.js";
import { localDate } from "../plan.js";
import { quotaState, scoreTake, weakPhonemes } from "../pron.js";
import { ActiveTimer } from "../timer.js";
import { h } from "../ui.js";

function phraseSlug(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[.,?!'’]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function itemWords(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[.,?!'’]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function scoreColor(score) {
  if (score >= 80) return "var(--accent)";
  if (score >= 60) return "var(--warn)";
  return "var(--bad)";
}

export function render(ctx, root) {
  const content = lessonContent(
    ctx.data.sounds,
    ctx.data.sequence,
    ctx.data.prosody,
    ctx.state.lessonDay,
    ctx.state,
  );
  const items = speakItems(content);
  const prosodySet = new Set((content.prosodyItems || []).map((p) => p.text));
  const soundByIpa = new Map((ctx.data.sounds || []).map((s) => [s.ipa, s]));

  const isMockAzure =
    location.hostname === "localhost" &&
    location.search.includes("mockAzure=1");

  let destroyed = false;
  let audio = null;
  let playSeq = 0;
  let cancelPlay = null;
  let activeRec = null;
  const objectUrls = new Set();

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

  function playModel(item) {
    const isPhrase = prosodySet.has(item) || /\s/.test(String(item).trim());
    const src = isPhrase
      ? `data/s1/media/audio/p-${phraseSlug(item)}.mp3`
      : `data/s1/media/audio/${String(item).toLowerCase()}.mp3`;
    return playSrc(src);
  }

  function iconFor(word) {
    return ctx.data.icons?.[String(word || "").toLowerCase()] || null;
  }

  let lastSavedAt = Date.now();
  const timer = new ActiveTimer("speak", (_, s) => {
    const key = localDate();
    if (!ctx.state.secs) ctx.state.secs = {};
    if (!ctx.state.secs[key]) ctx.state.secs[key] = {};
    ctx.state.secs[key].speak = (ctx.state.secs[key].speak || 0) + s;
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
    h("h1", {}, "Nhại + chấm"),
    h("span", {}),
  );

  const quotaBox = h("div", {});

  function renderQuota() {
    const q = quotaState(ctx.state, localDate().slice(0, 7));
    if (q === "over") {
      quotaBox.replaceChildren(
        h(
          "section.card",
          {},
          h("p.warn", {}, "Đã hết lượt chấm tháng này: chỉ tự nghe lại."),
        ),
      );
    } else if (q === "warn") {
      quotaBox.replaceChildren(
        h(
          "section.card",
          {},
          h("p.warn", {}, "Sắp hết 5 giờ chấm miễn phí của tháng."),
        ),
      );
    } else {
      quotaBox.replaceChildren();
    }
  }

  renderQuota();

  const stageEl = h("div", {});

  if (items.length === 0) {
    stageEl.append(
      h(
        "section.card",
        {},
        h("p", {}, "Hôm nay chưa có mục luyện nói."),
        h("a.primary", { href: "#/" }, "Về Hôm nay"),
      ),
    );
  } else {
    let idx = 0;

    const showItem = () => {
      stopAudio();
      const item = items[idx];
      let busy = false;
      let latestUrl = null;

      const words = itemWords(item);
      const icons = words.map((w) => iconFor(w)).filter(Boolean);
      const iconsRow =
        icons.length > 0
          ? h(
              "div",
              {
                style:
                  "display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:12px 0;",
              },
              ...icons.map((ic) =>
                h("img", {
                  src: `data/s1/media/icons/${ic.file}`,
                  alt: "",
                  style: "width:56px;height:56px;display:block;",
                }),
              ),
            )
          : h(
              "p.muted",
              { style: "text-align:center;margin:16px 0;" },
              "Nghe mẫu rồi nhại lại.",
            );

      const revealBtn = h(
        "button",
        {
          type: "button",
          style: "min-height:32px;padding:4px 12px;font-size:14px;",
          onclick: () => {
            revealBtn.replaceWith(
              h("p", { style: "font-weight:700;font-size:18px;margin:4px 0;" }, item),
            );
          },
        },
        "chữ",
      );

      const replayBtn = h(
        "button",
        {
          type: "button",
          style: "flex:1;display:none;",
          onclick: () => {
            if (latestUrl) playSrc(latestUrl);
          },
        },
        "Nghe lại bản ghi",
      );

      const modelBtn = h(
        "button",
        {
          type: "button",
          style: "flex:1;",
          onclick: () => {
            playModel(item);
          },
        },
        "Nghe mẫu",
      );

      const resultBox = h("div", { style: "margin-top:12px;" });

      const prevBtn = h(
        "button",
        {
          type: "button",
          style: "flex:1;",
          disabled: idx === 0,
          onclick: () => {
            if (busy || activeRec || idx <= 0) return;
            idx -= 1;
            showItem();
          },
        },
        "Trước",
      );

      const nextBtn = h(
        "button",
        {
          type: "button",
          style: "flex:1;",
          disabled: idx >= items.length - 1,
          onclick: () => {
            if (busy || activeRec || idx >= items.length - 1) return;
            idx += 1;
            showItem();
          },
        },
        "Sau",
      );

      const updateNav = () => {
        prevBtn.disabled = busy || Boolean(activeRec) || idx === 0;
        nextBtn.disabled = busy || Boolean(activeRec) || idx >= items.length - 1;
      };

      const renderFeedback = (parsed, messageVi) => {
        const nodes = [];
        if (messageVi) {
          nodes.push(h("p.warn", {}, messageVi));
        }
        if (parsed) {
          const total = Number.isFinite(parsed.overall?.total)
            ? Math.round(parsed.overall.total)
            : "";
          nodes.push(h("p", { style: "font-weight:700;margin-top:8px;" }, `Điểm: ${total}`));

          if (Array.isArray(parsed.words) && parsed.words.length > 0) {
            const wordRow = h(
              "div",
              {
                style:
                  "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;",
              },
              ...parsed.words.map((w) => {
                const ic = iconFor(w.word);
                let labelNode;
                if (ic) {
                  labelNode = h("img", {
                    src: `data/s1/media/icons/${ic.file}`,
                    alt: "",
                    style: "width:44px;height:44px;display:block;",
                  });
                } else {
                  const wBtn = h(
                    "button",
                    {
                      type: "button",
                      style: "min-height:32px;padding:4px 10px;font-size:13px;",
                      onclick: () => {
                        wBtn.replaceWith(
                          h("span", { style: "font-weight:600;padding:4px 6px;" }, w.word),
                        );
                      },
                    },
                    "chữ",
                  );
                  labelNode = wBtn;
                }
                return h(
                  "div",
                  {
                    style: `border:2px solid ${scoreColor(w.score)};border-radius:12px;padding:6px 8px;display:inline-flex;flex-direction:column;align-items:center;gap:4px;`,
                  },
                  labelNode,
                  h("span.muted", { style: "font-size:13px;" }, String(Math.round(w.score))),
                );
              }),
            );
            nodes.push(wordRow);
          }

          const weak = weakPhonemes(parsed);
          if (weak.length > 0) {
            nodes.push(h("h3.bad", { style: "margin-top:12px;" }, "Âm cần sửa"));
            for (const ipa of weak) {
              const s = soundByIpa.get(ipa);
              nodes.push(
                h(
                  "div",
                  { style: "padding:6px 0;border-top:1px solid var(--line);" },
                  h("p", { style: "font-weight:700;margin:2px 0;" }, s?.name_vi || ipa),
                  s?.tip_vi ? h("p.muted", { style: "margin:2px 0;" }, s.tip_vi) : null,
                ),
              );
            }
          } else {
            nodes.push(h("p.good", { style: "margin-top:8px;" }, "Các âm đều ổn."));
          }
        }
        resultBox.replaceChildren(...nodes.filter(Boolean));
      };

      const recBtn = h(
        "button.primary",
        {
          type: "button",
          onclick: async () => {
            if (busy) return;

            if (!activeRec) {
              stopAudio();
              try {
                const rec = await startRecording();
                if (destroyed) {
                  rec.stop().catch(() => {});
                  return;
                }
                activeRec = rec;
                recBtn.textContent = "Dừng";
                updateNav();
              } catch (err) {
                const code = err?.message || "";
                const msg =
                  code === "mic-denied"
                    ? "Chưa cho phép micro. Vào cài đặt trình duyệt để bật."
                    : code === "no-mic"
                      ? "Không tìm thấy micro."
                      : "Không thể ghi âm. Thử lại sau.";
                resultBox.replaceChildren(h("p.bad", {}, msg));
              }
              return;
            }

            const rec = activeRec;
            activeRec = null;
            busy = true;
            recBtn.disabled = true;
            recBtn.textContent = "Đang chấm...";
            updateNav();

            try {
              const blob = await rec.stop();
              if (destroyed) return;

              if (!ctx.state.recordings) ctx.state.recordings = {};
              const slot = Number.isInteger(ctx.state.recordings[item])
                ? ctx.state.recordings[item] % 3
                : 0;
              const recKey = `speak:${item}:${slot}`;
              ctx.state.recordings[item] = (slot + 1) % 3;
              await ctx.store.putRecording(recKey, blob);
              if (destroyed) return;

              latestUrl = URL.createObjectURL(blob);
              objectUrls.add(latestUrl);
              replayBtn.style.display = "inline-flex";

              const origKey = ctx.state.settings?.azureKey || "";
              const takeOpts = {
                state:
                  isMockAzure && !origKey
                    ? {
                        ...ctx.state,
                        settings: { ...ctx.state.settings, azureKey: "mock" },
                      }
                    : ctx.state,
                blob,
                referenceText: item,
              };
              if (isMockAzure) {
                takeOpts.assessFn = async () => {
                  const res = await fetch("/native/tests/fixtures/azure-think-bad.json");
                  if (!res.ok) throw new Error(`azure-${res.status}`);
                  return res.json();
                };
                takeOpts.toWavFn = async () => ({
                  wav: new ArrayBuffer(4),
                  seconds: 1,
                  peak: 0.5,
                });
              }

              const result = await scoreTake(takeOpts);
              if (destroyed) return;

              if (isMockAzure && !origKey) {
                ctx.state = {
                  ...result.state,
                  settings: { ...result.state.settings, azureKey: origKey },
                };
              } else {
                ctx.state = result.state;
              }
              await ctx.save();
              if (destroyed) return;

              renderQuota();
              renderFeedback(result.parsed, result.messageVi);
            } finally {
              if (!destroyed) {
                busy = false;
                recBtn.disabled = false;
                recBtn.textContent = "Ghi âm";
                updateNav();
              }
            }
          },
        },
        "Ghi âm",
      );

      stageEl.replaceChildren(
        h(
          "section.card",
          {},
          h("p.muted", {}, `Mục ${idx + 1}/${items.length}`),
          iconsRow,
          h("div", { style: "text-align:center;margin-bottom:10px;" }, revealBtn),
          h("div", { style: "display:flex;gap:8px;" }, modelBtn, replayBtn),
          recBtn,
          resultBox,
          h("div", { style: "display:flex;gap:8px;margin-top:14px;" }, prevBtn, nextBtn),
        ),
      );
    };

    showItem();
  }

  root.append(...[topBar, quotaBox, stageEl].filter(Boolean));

  return () => {
    destroyed = true;
    timer.stop();
    if (activeRec) {
      const r = activeRec;
      activeRec = null;
      r.stop().catch(() => {});
    }
    stopAudio();
    for (const url of objectUrls) {
      URL.revokeObjectURL(url);
    }
    objectUrls.clear();
    ctx.save().catch(() => {});
  };
}
