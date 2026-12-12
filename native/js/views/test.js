// End-of-stage exit test view: discrimination, video comprehension, optional speaking, and active timer.
import { startRecording } from "../../../js/recorder.js";
import { WAIT_MS, recordExam, retestAllowed, scoreExam, speakingWords } from "../exam.js";
import { localDate, testOpen, totalHours } from "../plan.js";
import { scoreTake } from "../pron.js";
import { ActiveTimer } from "../timer.js";
import { fmtHours, h } from "../ui.js";

const YT_API_SRC = "https://www.youtube.com/iframe_api";
let ytReadyPromise = null;

export function loadYouTubeApi() {
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytReadyPromise) {
    return ytReadyPromise;
  }
  ytReadyPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === "function") prev();
      resolve(window.YT);
    };
    if (!document.querySelector(`script[src="${YT_API_SRC}"]`)) {
      const script = document.createElement("script");
      script.src = YT_API_SRC;
      document.head.append(script);
    }
  });
  return ytReadyPromise;
}

export function formatDateVi(ms) {
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function videoIdFromSource(ctx, sourceId) {
  const direct = ctx.data.embed?.[sourceId]?.video;
  if (direct) return direct;
  const src = (ctx.data.listening?.sources || []).find((s) => s.id === sourceId);
  if (!src?.url) return "";
  try {
    return new URL(src.url).searchParams.get("v") || "";
  } catch {
    return "";
  }
}

export function render(ctx, root) {
  const topBar = h(
    "div.top",
    {},
    h("a", { href: "#/" }, "← Hôm nay"),
    h("h1", {}, "Bài kiểm tra"),
    h("span", {}),
  );

  if (!testOpen(ctx.state, ctx.data.stages)) {
    const stageEntry = ctx.data.stages?.[ctx.state.stage - 1];
    const reqHours = stageEntry?.hours?.[1] ?? 200;
    const currentHours = fmtHours(totalHours(ctx.state));
    root.append(
      ...[
        topBar,
        h(
          "section.card",
          {},
          h(
            "p",
            {},
            `Bài kiểm tra mở khi đủ ${reqHours} giờ. Bạn đang có ${currentHours} giờ.`,
          ),
          h("p", { style: "margin-top:12px;" }, h("a", { href: "#/" }, "Về Hôm nay")),
        ),
      ].filter(Boolean),
    );
    return;
  }

  const nowMs = Date.now();
  if (!retestAllowed(ctx.state, nowMs)) {
    const stageTests = (ctx.state?.tests || []).filter(
      (t) => t.stage === ctx.state.stage,
    );
    const last = stageTests[stageTests.length - 1];
    const unlockDate = formatDateVi((last?.at || nowMs) + WAIT_MS);
    root.append(
      ...[
        topBar,
        h(
          "section.card",
          {},
          h(
            "p",
            {},
            `Lần trước chưa đạt. Có thể làm lại sau ngày ${unlockDate}.`,
          ),
          h("p", { style: "margin-top:12px;" }, h("a", { href: "#/" }, "Về Hôm nay")),
        ),
      ].filter(Boolean),
    );
    return;
  }

  const isMockAzure =
    location.hostname === "localhost" &&
    location.search.includes("mockAzure=1");

  let destroyed = false;
  let audio = null;
  let playSeq = 0;
  let cancelPlay = null;
  let activeRec = null;
  let activePlayer = null;
  let playerToken = 0;
  let examFinished = false;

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

  function playWord(word) {
    return playSrc(`data/s1/media/audio/${String(word).toLowerCase()}.mp3`);
  }

  function iconFor(word) {
    return ctx.data.icons?.[String(word || "").toLowerCase()] || null;
  }

  function stopRecordingIfAny() {
    if (activeRec) {
      const r = activeRec;
      activeRec = null;
      r.stop().catch(() => {});
    }
  }

  function destroyPlayer() {
    playerToken += 1;
    timer.setPlaying(false);
    if (activePlayer && typeof activePlayer.destroy === "function") {
      try {
        activePlayer.destroy();
      } catch {
        // Ignore teardown errors from an unmounted iframe.
      }
    }
    activePlayer = null;
  }

  let lastSavedAt = Date.now();
  const timer = new ActiveTimer("test", (_, s) => {
    const key = localDate();
    if (!ctx.state.secs) ctx.state.secs = {};
    if (!ctx.state.secs[key]) ctx.state.secs[key] = {};
    ctx.state.secs[key].test = (ctx.state.secs[key].test || 0) + s;
    const now = Date.now();
    if (now - lastSavedAt >= 30_000) {
      lastSavedAt = now;
      ctx.save().catch(() => {});
    }
  });
  timer.start();

  const stageEl = h("div", {});

  function renderStart() {
    let loading = false;
    const errEl = h("div", {});
    const startBtn = h(
      "button.primary",
      {
        type: "button",
        onclick: async () => {
          if (loading) return;
          loading = true;
          startBtn.disabled = true;
          startBtn.textContent = "Đang tải đề...";
          errEl.replaceChildren();
          try {
            const res = await fetch("data/s1/exit_test.json");
            if (!res.ok) throw new Error(`fetch-${res.status}`);
            const exam = await res.json();
            if (destroyed) return;
            runExam(exam);
          } catch {
            if (destroyed) return;
            loading = false;
            startBtn.disabled = false;
            startBtn.textContent = "Bắt đầu";
            errEl.replaceChildren(
              h("p.bad", {}, "Không tải được đề kiểm tra. Kiểm tra mạng rồi thử lại."),
            );
          }
        },
      },
      "Bắt đầu",
    );

    stageEl.replaceChildren(
      h(
        "section.card",
        {},
        h("h2", {}, "Bài kiểm tra cuối giai đoạn"),
        h("p", {}, "Bài kiểm tra gồm 3 phần:"),
        h(
          "ol",
          {},
          h("li", {}, "Nghe và chọn: phân biệt cặp từ giống nhau (mốc đạt 90%)."),
          h("li", {}, "Hiểu video: xem video, trả lời câu hỏi rồi tự đối chiếu đáp án (mốc đạt 70%)."),
          h("li", {}, "Nói (chỉ để biết): đọc theo mẫu để chấm điểm tham khảo, có thể bỏ qua."),
        ),
        startBtn,
        errEl,
      ),
    );
  }

  function runExam(exam) {
    const discItems = exam.discrimination?.items || [];
    const videos = exam.comprehension?.videos || [];
    const speakList = speakingWords(ctx.data.sounds);

    const discAnswers = [];
    const compAnswers = [];
    const speakScoreMap = new Map();
    let speakSkipped = false;

    function startPart1() {
      if (discItems.length === 0) {
        startPart2();
        return;
      }
      let idx = 0;

      const renderItem = () => {
        if (idx >= discItems.length) {
          stopAudio();
          startPart2();
          return;
        }
        const item = discItems[idx];
        const choices = [item.target, item.other];
        const targetWord = item[item.play];
        const icon1 = iconFor(choices[0]);
        const icon2 = iconFor(choices[1]);
        const useIcons = Boolean(icon1 && icon2);
        let answered = false;

        const choiceButtons = choices.map((word, cIdx) => {
          const icon = cIdx === 0 ? icon1 : icon2;
          const labelNode = useIcons
            ? h("img", {
                src: `data/s1/media/icons/${icon.file}`,
                alt: "",
                style: "width:48px;height:48px;display:block;",
              })
            : String(cIdx + 1);

          return h(
            "button",
            {
              type: "button",
              style: "flex:1;min-height:68px;font-size:20px;font-weight:700;",
              onclick: () => {
                if (answered) return;
                answered = true;
                for (const b of choiceButtons) b.disabled = true;
                discAnswers.push(word === targetWord);
                idx += 1;
                renderItem();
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
                  const ok = await playWord(choices[0]);
                  if (ok && !destroyed) {
                    await playWord(choices[1]);
                  }
                },
              },
              "Nghe lại hai từ",
            )
          : null;

        const replayBtn = h(
          "button.primary",
          {
            type: "button",
            onclick: () => {
              playWord(targetWord);
            },
          },
          "Nghe",
        );

        stageEl.replaceChildren(
          h(
            "section.card",
            {},
            h("h2", {}, "Phần 1: Nghe và chọn"),
            h("p.muted", {}, `Câu ${idx + 1}/${discItems.length}`),
            listenBothBtn,
            replayBtn,
            h(
              "div",
              { style: "display:flex;gap:10px;margin-top:10px;" },
              ...choiceButtons,
            ),
          ),
        );

        playWord(targetWord);
      };

      renderItem();
    }

    function startPart2() {
      stopAudio();
      if (videos.length === 0) {
        startPart3();
        return;
      }
      let vIdx = 0;

      const renderVideo = () => {
        destroyPlayer();
        if (vIdx >= videos.length) {
          startPart3();
          return;
        }

        const video = videos[vIdx];
        const questions = video.questions || [];
        const videoResults = new Array(questions.length).fill(null);

        const playerTarget = h("div", {});
        const playerWrap = h(
          "div",
          {
            style:
              "width:100%;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden;margin:10px 0;",
          },
          playerTarget,
        );

        const videoId = videoIdFromSource(ctx, video.source);
        const token = ++playerToken;
        if (videoId) {
          loadYouTubeApi().then((YT) => {
            if (destroyed || token !== playerToken || !YT || !YT.Player) return;
            activePlayer = new YT.Player(playerTarget, {
              width: "100%",
              height: "100%",
              videoId,
              playerVars: {
                playsinline: 1,
                rel: 0,
              },
              events: {
                onStateChange: (event) => {
                  if (destroyed || token !== playerToken) return;
                  timer.setPlaying(event?.data === 1);
                },
              },
            });
          });
        }

        const nextBtn = h(
          "button.primary",
          {
            type: "button",
            disabled: questions.length > 0,
            onclick: () => {
              if (videoResults.some((v) => typeof v !== "boolean")) return;
              compAnswers.push(...videoResults);
              vIdx += 1;
              renderVideo();
            },
          },
          vIdx < videos.length - 1 ? "Video tiếp theo" : "Sang phần nói",
        );

        const updateNext = () => {
          nextBtn.disabled = videoResults.some((v) => typeof v !== "boolean");
        };

        const qNodes = questions.map((q, qIdx) => {
          const noteInput = h("textarea", {
            rows: "2",
            placeholder: "Ghi chú câu trả lời (không bắt buộc)",
            style:
              "width:100%;font:inherit;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:#0b1324;color:var(--text);resize:vertical;margin:6px 0;",
          });

          const answerBox = h("div", { style: "margin-top:6px;" });
          const revealBtn = h(
            "button.secondary",
            {
              type: "button",
              onclick: () => {
                revealBtn.disabled = true;
                const statusEl = h("p.muted", { style: "margin-top:6px;" });

                const choose = (ok) => {
                  videoResults[qIdx] = ok;
                  statusEl.className = ok ? "good" : "bad";
                  statusEl.textContent = ok ? "Đã chọn: Đúng" : "Đã chọn: Sai";
                  updateNext();
                };

                const yesBtn = h(
                  "button",
                  {
                    type: "button",
                    style: "flex:1;",
                    onclick: () => choose(true),
                  },
                  "Đúng",
                );
                const noBtn = h(
                  "button",
                  {
                    type: "button",
                    style: "flex:1;",
                    onclick: () => choose(false),
                  },
                  "Sai",
                );

                answerBox.replaceChildren(
                  h("p.note", {}, `Đáp án: ${q.a_vi}`),
                  h("div", { style: "display:flex;gap:8px;margin-top:8px;" }, yesBtn, noBtn),
                  statusEl,
                );
              },
            },
            "Xem đáp án",
          );

          return h(
            "div",
            { style: "padding:10px 0;border-top:1px solid var(--line);" },
            h("p", { style: "font-weight:600;" }, `${qIdx + 1}. ${q.q_vi}`),
            noteInput,
            revealBtn,
            answerBox,
          );
        });

        stageEl.replaceChildren(
          h(
            "section.card",
            {},
            h("h2", {}, "Phần 2: Hiểu video"),
            h("p.muted", {}, `Video ${vIdx + 1}/${videos.length}`),
            playerWrap,
            ...qNodes,
            nextBtn,
          ),
        );
      };

      renderVideo();
    }

    function startPart3() {
      destroyPlayer();
      stopAudio();
      if (speakList.length === 0) {
        speakSkipped = true;
        finishExam();
        return;
      }
      let wIdx = 0;

      const renderWord = () => {
        stopAudio();
        if (wIdx >= speakList.length) {
          finishExam();
          return;
        }

        const word = speakList[wIdx];
        let busy = false;

        const icon = iconFor(word);
        const visualNode = icon
          ? h(
              "div",
              { style: "display:flex;justify-content:center;margin:12px 0;" },
              h("img", {
                src: `data/s1/media/icons/${icon.file}`,
                alt: "",
                style: "width:56px;height:56px;display:block;",
              }),
            )
          : h("p.muted", { style: "text-align:center;margin:14px 0;" }, "Nghe mẫu rồi đọc lại.");

        const resultBox = h("div", { style: "margin-top:10px;" });

        const modelBtn = h(
          "button.secondary",
          {
            type: "button",
            onclick: () => {
              playWord(word);
            },
          },
          "Nghe mẫu",
        );

        const nextBtn = h(
          "button.secondary",
          {
            type: "button",
            onclick: () => {
              if (busy || activeRec) return;
              wIdx += 1;
              renderWord();
            },
          },
          wIdx < speakList.length - 1 ? "Từ tiếp" : "Xem kết quả",
        );

        const skipBtn = h(
          "button.secondary",
          {
            type: "button",
            onclick: () => {
              if (busy) return;
              stopRecordingIfAny();
              stopAudio();
              speakSkipped = true;
              finishExam();
            },
          },
          "Bỏ qua phần nói",
        );

        const updateButtons = () => {
          const locked = busy || Boolean(activeRec);
          nextBtn.disabled = locked;
          skipBtn.disabled = busy;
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
                  updateButtons();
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
              updateButtons();

              try {
                const blob = await rec.stop();
                if (destroyed) return;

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
                  referenceText: word,
                };
                if (isMockAzure) {
                  takeOpts.assessFn = async () => {
                    const res = await fetch("/native/tests/fixtures/azure-think-good.json");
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

                const nodes = [];
                if (result.messageVi) {
                  nodes.push(h("p.warn", {}, result.messageVi));
                }
                if (result.parsed && Number.isFinite(result.parsed.overall?.total)) {
                  const score = Math.round(result.parsed.overall.total);
                  speakScoreMap.set(wIdx, result.parsed.overall.total);
                  nodes.push(
                    h("p", { style: "font-weight:700;" }, `Điểm: ${score}`),
                  );
                }
                resultBox.replaceChildren(...nodes.filter(Boolean));
              } finally {
                if (!destroyed) {
                  busy = false;
                  recBtn.disabled = false;
                  recBtn.textContent = "Ghi âm";
                  updateButtons();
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
            h("h2", {}, "Phần 3: Nói (chỉ để biết)"),
            h("p.muted", {}, `Từ ${wIdx + 1}/${speakList.length}`),
            visualNode,
            modelBtn,
            recBtn,
            resultBox,
            nextBtn,
            skipBtn,
          ),
        );
      };

      renderWord();
    }

    async function finishExam() {
      if (examFinished) return;
      examFinished = true;
      destroyPlayer();
      stopRecordingIfAny();
      stopAudio();

      const result = scoreExam({ discAnswers, compAnswers }, exam);
      ctx.state = recordExam(ctx.state, result, Date.now());
      await ctx.save();
      if (destroyed) return;

      const discPct = Math.round(result.disc * 100);
      const compPct = Math.round(result.comp * 100);
      const discPassPct = Math.round((exam.discrimination?.pass_ratio ?? 0.9) * 100);
      const compPassPct = Math.round((exam.comprehension?.pass_ratio ?? 0.7) * 100);

      const scores = [...speakScoreMap.values()];
      const speakText =
        speakSkipped || scores.length === 0
          ? "Nói: bỏ qua"
          : `Nói: ${Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)} điểm (chỉ để biết)`;

      const verdictNode = result.passed
        ? h("p.good", { style: "font-weight:700;margin-top:12px;" }, "Đạt! Lên GĐ2. GĐ2 đang được soạn.")
        : h(
            "p.bad",
            { style: "font-weight:700;margin-top:12px;" },
            "Chưa đạt. Học tiếp, giờ học vẫn được cộng. Làm lại sau 7 ngày.",
          );

      stageEl.replaceChildren(
        h(
          "section.card",
          {},
          h("h2", {}, "Kết quả bài kiểm tra"),
          h("p", {}, `Nghe phân biệt: ${discPct}% (mốc đạt ${discPassPct}%)`),
          h("p", {}, `Hiểu video: ${compPct}% (mốc đạt ${compPassPct}%)`),
          h("p.muted", {}, speakText),
          verdictNode,
          h("a.primary", { href: "#/", style: "margin-top:14px;" }, "Về Hôm nay"),
        ),
      );
    }

    startPart1();
  }

  renderStart();
  root.append(...[topBar, stageEl].filter(Boolean));

  return () => {
    destroyed = true;
    timer.stop();
    stopRecordingIfAny();
    stopAudio();
    destroyPlayer();
    ctx.save().catch(() => {});
  };
}
