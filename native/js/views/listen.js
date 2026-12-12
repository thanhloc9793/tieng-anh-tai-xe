// Listening view: YouTube/external source player, active session timer, comprehension prompt, and manual time entry.
import { totalHours } from "../plan.js";
import { pickSource, addListen } from "../sources.js";
import { ActiveTimer } from "../timer.js";
import { h } from "../ui.js";

const YT_API_SRC = "https://www.youtube.com/iframe_api";
const ANSWERS = [
  { value: "yes", label: "Hiểu được" },
  { value: "partly", label: "Hiểu một phần" },
  { value: "no", label: "Không hiểu" },
];

let ytReadyPromise = null;

function loadYouTubeApi() {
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

function buildQuestion(onAnswer) {
  let busy = false;
  const buttons = ANSWERS.map(({ value, label }) =>
    h(
      "button.secondary",
      {
        type: "button",
        onclick: async () => {
          if (busy) return;
          busy = true;
          try {
            await onAnswer(value);
          } finally {
            busy = false;
          }
        },
      },
      label,
    ),
  );
  return h("div", {}, h("p", {}, "Bạn theo kịp ý chính không?"), ...buttons);
}

export function render(ctx, root) {
  const source = pickSource(
    ctx.data.listening,
    ctx.data.embed,
    ctx.state,
    totalHours(ctx.state),
  );

  const topBar = h(
    "div.top",
    {},
    h("a", { href: "#/" }, "← Hôm nay"),
    h("h1", {}, "Nghe video"),
    h("span", {}),
  );

  if (!source) {
    root.append(
      ...[
        topBar,
        h(
          "section.card",
          {},
          h("p.muted", {}, "Chưa có nguồn nghe phù hợp."),
          h("p", {}, h("a", { href: "#/" }, "Về Hôm nay")),
        ),
      ].filter(Boolean),
    );
    return;
  }

  const embed = ctx.data.embed?.[source.id] || {};
  const isEmbed = Boolean(embed.list || embed.video);

  let sessionSecs = 0;
  let answered = false;
  let destroyed = false;
  let player = null;

  const counterEl = h("p.muted", {}, "Đã nghe phiên này: 0 phút");
  const updateCounter = () => {
    counterEl.textContent = `Đã nghe phiên này: ${Math.round(sessionSecs / 60)} phút`;
  };

  // Listening counts only while the video plays, not while the learner taps around.
  const timer = new ActiveTimer("listen", (_, s) => {
    if (!timer.playing) return;
    sessionSecs += s;
    updateCounter();
  });

  const sessionPromptEl = h("div", {});
  const endBtn = h(
    "button.primary",
    {
      type: "button",
      onclick: () => {
        timer.stop();
        endBtn.disabled = true;
        sessionPromptEl.replaceChildren(
          buildQuestion(async (answer) => {
            answered = true;
            const mins = Math.round(sessionSecs / 60);
            ctx.state = addListen(ctx.state, source.id, source.kind, sessionSecs, answer);
            await ctx.save();
            sessionSecs = 0;
            updateCounter();
            sessionPromptEl.replaceChildren(
              h("p.good", {}, `Đã lưu ${mins} phút.`),
              h("p", {}, h("a", { href: "#/" }, "Về Hôm nay")),
            );
          }),
        );
      },
    },
    "Kết thúc phiên",
  );

  let playerWrap = null;
  let externalBlock = null;

  if (isEmbed) {
    const playerTarget = h("div", {});
    playerWrap = h(
      "div",
      {
        style:
          "width:100%;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden;margin:10px 0;",
      },
      playerTarget,
    );

    timer.start();

    loadYouTubeApi().then((YT) => {
      if (destroyed || !YT || !YT.Player) return;
      const options = {
        width: "100%",
        height: "100%",
        events: {
          onStateChange: (event) => {
            const state = event?.data;
            timer.setPlaying(state === 1);
            if (state === 1 && embed.list && typeof event.target?.getPlaylistIndex === "function") {
              const idx = event.target.getPlaylistIndex();
              if (typeof idx === "number" && idx >= 0) {
                if (!ctx.state.sourcePos) ctx.state.sourcePos = {};
                if (ctx.state.sourcePos[source.id] !== idx) {
                  ctx.state.sourcePos[source.id] = idx;
                  ctx.save().catch(() => {});
                }
              }
            }
          },
        },
      };
      if (embed.list) {
        options.playerVars = {
          listType: "playlist",
          list: embed.list,
          index: ctx.state.sourcePos?.[source.id] || 0,
          playsinline: 1,
          rel: 0,
        };
      } else {
        options.videoId = embed.video;
        options.playerVars = {
          playsinline: 1,
          rel: 0,
        };
      }
      player = new YT.Player(playerTarget, options);
    });
  } else if (embed.external) {
    externalBlock = h(
      "div",
      {},
      h(
        "button.primary",
        {
          type: "button",
          onclick: () => {
            window.open(source.url, "_blank", "noopener");
          },
        },
        "Mở trang nghe",
      ),
      h(
        "p.note",
        {},
        "Trang nghe sẽ mở ở thẻ mới. Nghe xong hãy quay lại đây và nhập số phút ở mục bên dưới.",
      ),
    );
  }

  const sourceCard = h(
    "section.card",
    {},
    h("h2", {}, source.title),
    source.note_vi ? h("p.muted", {}, source.note_vi) : null,
    playerWrap,
    isEmbed ? counterEl : null,
    isEmbed ? endBtn : null,
    isEmbed ? sessionPromptEl : null,
    externalBlock,
  );

  const manualInput = h("input", {
    type: "number",
    min: "1",
    max: "300",
    inputmode: "numeric",
    placeholder: "1–300",
    style:
      "width:100%;font:inherit;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:#0b1324;color:var(--text);",
  });
  const manualStatusEl = h("div", {});

  const manualCard = h(
    "section.card",
    {},
    h("h2", {}, "Tôi đã xem ở chỗ khác"),
    h("label.field", {}, "Số phút đã nghe", manualInput),
    buildQuestion(async (answer) => {
      const raw = Number(manualInput.value);
      if (!Number.isFinite(raw) || raw < 1 || raw > 300) {
        manualStatusEl.replaceChildren(
          h("p.bad", {}, "Nhập số phút từ 1 đến 300."),
        );
        return;
      }
      const mins = Math.round(raw);
      ctx.state = addListen(ctx.state, source.id, source.kind, mins * 60, answer);
      await ctx.save();
      manualInput.value = "";
      manualStatusEl.replaceChildren(
        h("p.good", {}, `Đã lưu ${mins} phút.`),
        h("p", {}, h("a", { href: "#/" }, "Về Hôm nay")),
      );
    }),
    manualStatusEl,
  );

  root.append(...[topBar, sourceCard, manualCard].filter(Boolean));

  return () => {
    destroyed = true;
    timer.stop();
    if (player && typeof player.destroy === "function") {
      try {
        player.destroy();
      } catch {
        // Ignore teardown errors from an unmounted iframe.
      }
      player = null;
    }
    if (sessionSecs >= 30 && !answered) {
      const secs = sessionSecs;
      sessionSecs = 0;
      answered = true;
      ctx.state = addListen(ctx.state, source.id, source.kind, secs, "no");
      ctx.save().catch(() => {});
    }
  };
}
