// Shared view helpers for stage 2 screens: audio player, activity timer, record button and emoji icons.
import { startRecording } from "../../js/recorder.js";
import { localDate } from "./plan.js";
import { ActiveTimer } from "./timer.js";
import { h } from "./ui.js";

export const S2_MEDIA = "data/s2/media";
export const S3_MEDIA = "data/s3/media";

// Stages 3 and 4 run the same reading screens on their own data: { n, sd: ctx.data.s<n>, media }.
export function readingStage(ctx) {
  const n = ctx.state.stage >= 4 ? 4 : 3;
  return { n, sd: ctx.data[`s${n}`], media: `data/s${n}/media` };
}

// Stage of a story or card id ("s4-u2-d1", "s:s4-u2-d1:0").
export function mediaForStory(id) {
  return String(id).includes("s4-") ? "data/s4/media" : S3_MEDIA;
}

export function makePlayer() {
  const el = new Audio();
  let seq = 0;
  let cancel = null;
  function stop() {
    seq += 1;
    if (cancel) {
      const fn = cancel;
      cancel = null;
      fn();
    }
    el.pause();
  }
  // Resolves true when the clip played to the end, false when it failed or was cut off.
  function play(src) {
    stop();
    const mine = seq;
    el.src = src;
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        el.removeEventListener("ended", onEnd);
        el.removeEventListener("error", onErr);
        resolve(ok);
      };
      const onEnd = () => finish(mine === seq);
      const onErr = () => finish(false);
      cancel = () => finish(false);
      el.addEventListener("ended", onEnd);
      el.addEventListener("error", onErr);
      const p = el.play();
      if (p && p.catch) p.catch(() => finish(false));
    });
  }
  async function playAll(srcs) {
    for (const src of srcs) {
      if (!(await play(src))) return false;
    }
    return true;
  }
  return { play, playAll, stop };
}

// Counts active seconds into state.secs[today][activity], saving every 30 s.
export function activityTimer(ctx, activity) {
  let lastSaved = Date.now();
  const timer = new ActiveTimer(activity, (_, s) => {
    const key = localDate();
    ctx.state.secs = ctx.state.secs || {};
    ctx.state.secs[key] = ctx.state.secs[key] || {};
    ctx.state.secs[key][activity] = (ctx.state.secs[key][activity] || 0) + s;
    if (Date.now() - lastSaved >= 30_000) {
      lastSaved = Date.now();
      ctx.save().catch(() => {});
    }
  });
  timer.start();
  return timer;
}

export function micErrorVi(err) {
  const code = err?.message || "";
  if (code === "mic-denied") return "Chưa cho phép micro. Vào cài đặt trình duyệt để bật.";
  if (code === "no-mic") return "Không tìm thấy micro.";
  return "Không thể ghi âm. Thử lại sau.";
}

// A tap-to-start, tap-to-stop record button. onBlob runs with the recording; onError with a Vietnamese message.
// maxSecs stops the recording by itself (Azure short-audio REST takes at most 60 s).
export function recordButton({ onBlob, onError, onStart, maxSecs = 0 }) {
  let rec = null;
  let busy = false;
  let limit = null;
  const btn = h("button.primary", {
    type: "button",
    onclick: async () => {
      if (busy) return;
      if (!rec) {
        try {
          onStart?.();
          rec = await startRecording();
          btn.textContent = "Dừng";
          if (maxSecs > 0) limit = setTimeout(() => rec && btn.click(), maxSecs * 1000);
        } catch (err) {
          onError?.(micErrorVi(err));
        }
        return;
      }
      clearTimeout(limit);
      const r = rec;
      rec = null;
      busy = true;
      btn.disabled = true;
      btn.textContent = "Đang chấm...";
      try {
        await onBlob(await r.stop());
      } finally {
        busy = false;
        btn.disabled = false;
        btn.textContent = "Ghi âm";
      }
    },
  }, "Ghi âm");
  btn.cancel = () => {
    clearTimeout(limit);
    if (rec) rec.stop().catch(() => {});
    rec = null;
  };
  return btn;
}

// Emoji string -> row of Twemoji images from <base>/icons.json ({emoji: {files: [...]}}).
export function emojiIcons(icons, emoji, size = 96, base = S2_MEDIA) {
  const entry = icons?.[emoji];
  const files = entry?.files || [];
  if (files.length === 0) return h("div.icons", { style: `font-size:${size * 0.8}px;text-align:center;` }, emoji || "");
  return h("div.icons", { style: "display:flex;gap:8px;justify-content:center;margin:8px 0;" },
    ...files.map((f) => h("img", { src: `${base}/icons/${f}`, alt: "", width: size, height: size })));
}

export function revealGloss(gloss) {
  const box = h("span.muted", {});
  const btn = h("button.chip", {
    type: "button",
    onclick: () => {
      box.textContent = gloss;
      btn.remove();
    },
  }, "Nghĩa");
  return h("div", { style: "text-align:center;margin:6px 0;" }, btn, box);
}
