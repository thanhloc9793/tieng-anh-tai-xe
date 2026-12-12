// Lesson player: the six steps in fixed order. Resumes at the first unfinished step.
import { h, STEPS } from "../ui.js";
import { findLesson } from "../content.js";
import { startRecording } from "../recorder.js";
import { isSpeechAvailable, listenDetailed } from "../speech.js";
import { analyzeSpeech, analyzeTyped, recordSounds } from "../feedback.js";
import { speechCard, typedCard } from "./feedback-ui.js";
import { dictationPicks, formatScript, isOrderCorrect, scrambled } from "../text.js";
import { newCard } from "../srs.js";
import { renderReviewSession } from "./review.js";
import { mouthChips } from "./sounds.js";

const TITLES = {
  watch: "1. Xem hội thoại",
  grammar: "2. Mẫu câu",
  shadow: "3. Nghe và nhại theo",
  record: "4. Thu âm và so sánh",
  dictation: "5. Nghe chép",
  chat: "6. Tin nhắn của khách",
  reflex: "7. Đóng vai phản xạ",
  review: "8. Ôn thẻ",
  script: "9. Kịch bản video",
};

const player = new Audio();
let settlePrev = null; // resolves the promise of the clip being cut off
export function play(url) {
  return new Promise((resolve) => {
    if (settlePrev) settlePrev(); // a cut-off clip must not leave its awaiter hanging
    let done = false;
    const settle = () => {
      if (done) return;
      done = true;
      if (settlePrev === settle) settlePrev = null;
      resolve();
    };
    settlePrev = settle;
    player.pause();
    player.src = url;
    player.onended = player.onerror = settle;
    player.play().catch(settle);
  });
}

let stopActiveRecording = async () => {};
let clearReflexTimer = () => {};

const shuffle = (arr) => arr.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

export async function render(ctx, root, id) {
  const lesson = findLesson(id);
  if (!lesson) {
    root.append(h("p", {}, "Không tìm thấy bài này. Có thể tuần này chưa được tải."), h("a", { href: "#/" }, "← Về trang chính"));
    return;
  }
  const done = () => ctx.state.stepsDone[id] || [];
  const step = STEPS.find((s) => !done().includes(s));
  if (!step) {
    root.append(h("section.card", {}, h("h2", {}, "Hoàn thành bài 🎉"), h("p", {}, lesson.title_vi),
      h("button.primary", { onclick: () => ctx.go("#/") }, "VỀ TRANG CHÍNH")));
    return;
  }

  const finish = async () => {
    ctx.state.stepsDone[id] = [...new Set([...done(), step])];
    if (step === "record") ensureCards(ctx, lesson);
    ctx.touchToday();
    if (STEPS.every((s) => ctx.state.stepsDone[id].includes(s)) && !ctx.state.completed.includes(id)) {
      ctx.state.completed.push(id);
    }
    await ctx.save();
    player.pause();
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };

  root.append(
    h("header.top", {}, h("a", { href: "#/", onclick: () => player.pause() }, "← Trang chính"), h("span.muted", {}, `Tuần ${lesson.week} · Bài ${lesson.order}`)),
    h("h2", {}, lesson.title_vi),
    h("div.steps", {}, ...STEPS.map((s) => h(`span${done().includes(s) ? ".done" : s === step ? ".now" : ""}`, { title: TITLES[s] }))),
    h("h3", {}, TITLES[step]),
  );
  const body = h("section.card");
  root.append(body);
  await STEP_VIEWS[step](ctx, body, lesson, finish);
  return () => {
    player.pause();
    stopActiveRecording();
    clearReflexTimer();
  };
}

export function ensureCards(ctx, lesson) {
  for (const p of lesson.phrases) if (!ctx.state.cards[p.id]) ctx.state.cards[p.id] = newCard(p.id);
}

const nextBtn = (label, onclick, disabled = false) => h("button.primary", { onclick, disabled }, label);

function phraseBlock(p) {
  const ipa = Object.entries(p.ipa || {}).map(([w, i]) => `${w} ${i}`).join(" · ");
  return h("div", {}, h("p.en", {}, p.en), h("p.vi", {}, p.vi), ipa ? h("p.ipa", {}, ipa) : null, mouthChips(p.ipa));
}

const STEP_VIEWS = {
  async watch(ctx, body, lesson, finish) {
    const mode = ctx.state.settings.subtitles; // en | vi | both | off
    const video = h("video", { src: lesson.video, controls: true, playsinline: true, preload: "auto", crossorigin: "anonymous" });
    const tEn = h("track", { kind: "subtitles", srclang: "en", label: "English", src: lesson.subs.en });
    const tVi = h("track", { kind: "subtitles", srclang: "vi", label: "Tiếng Việt", src: lesson.subs.vi });
    video.append(tEn, tVi);
    const viLine = h("p.subline");
    const apply = (m) => {
      video.textTracks[0].mode = m === "en" || m === "both" ? "showing" : "hidden";
      video.textTracks[1].mode = m === "vi" ? "showing" : "hidden";
      viLine.style.display = m === "both" ? "" : "none";
      sel.value = m;
    };
    const sel = h("select", { onchange: (e) => apply(e.target.value), "aria-label": "Phụ đề" },
      h("option", { value: "both" }, "Phụ đề: Anh + Việt"), h("option", { value: "en" }, "Phụ đề: Anh"),
      h("option", { value: "vi" }, "Phụ đề: Việt"), h("option", { value: "off" }, "Tắt phụ đề"));
    const btn = nextBtn("XONG", finish, true);
    video.addEventListener("ended", () => (btn.disabled = false));
    setTimeout(() => (btn.disabled = false), 10000);
    video.addEventListener("loadedmetadata", () => {
      apply(mode);
      tVi.track.addEventListener("cuechange", () => {
        const cue = tVi.track.activeCues?.[0];
        viLine.textContent = cue ? cue.text : "";
      });
    });
    body.append(video, viLine, h("div.row", {}, sel), ...(lesson.note_vi ? [h("p.note", {}, lesson.note_vi)] : []), btn);
  },

  async grammar(ctx, body, lesson, finish) {
    const g = lesson.grammar;
    const target = g.build.en;
    let picked = [];
    const pool = scrambled(target).map((w, k) => ({ w, k, used: false }));
    const line = h("p.en.buildline");
    const verdict = h("p");
    const poolRow = h("div.row.wordpool");
    const next = nextBtn("XONG", finish, true);
    const redraw = () => {
      line.textContent = picked.map((x) => x.w).join(" ") || "…";
      poolRow.replaceChildren(...pool.map((x) => h("button.word", {
        disabled: x.used,
        onclick: () => {
          x.used = true;
          picked.push(x);
          if (picked.length === pool.length) {
            const ok = isOrderCorrect(picked.map((y) => y.w), target);
            verdict.className = ok ? "good" : "bad";
            verdict.textContent = ok ? `Đúng rồi! ${target}` : `Chưa đúng. Câu đúng: ${target}`;
            next.disabled = false;
          }
          redraw();
        },
      }, x.w)));
    };
    body.append(
      h("p.en", {}, g.pattern),
      h("p.note", {}, g.explain_vi),
      ...g.examples.map((ex) => h("div.example", {},
        h("button", { onclick: () => play(ex.audio), "aria-label": "Nghe" }, "▶"),
        h("span", {}, h("b", {}, ex.en), h("br"), h("span.vi", {}, ex.vi)))),
      h("h3", {}, "Tự ghép câu"),
      h("p.vi", {}, g.build.vi),
      line, poolRow,
      h("div.row", {}, h("button", {
        onclick: () => { picked = []; pool.forEach((x) => (x.used = false)); verdict.textContent = ""; redraw(); },
      }, "↺ Làm lại")),
      verdict, next,
    );
    redraw();
  },

  async dictation(ctx, body, lesson, finish) {
    const items = dictationPicks(lesson.phrases);
    let i = 0;
    const show = () => {
      const p = items[i];
      const input = h("input.typein", { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Gõ câu bạn nghe được…" });
      const result = h("div");
      const go = nextBtn(i < items.length - 1 ? "TIẾP" : "XONG", () => (++i < items.length ? show() : finish()), true);
      const check = h("button", {
        onclick: () => {
          result.replaceChildren(typedCard(analyzeTyped(p.en, input.value), p.vi, p.en));
          go.disabled = false;
        },
      }, "Kiểm tra");
      input.addEventListener("keydown", (e) => e.key === "Enter" && check.click());
      body.replaceChildren(
        h("p.muted", {}, `Câu ${i + 1}/${items.length} · nghe rồi gõ lại bằng tiếng Anh`),
        h("div.row", {}, h("button", { onclick: () => play(p.audio.normal) }, "▶ Nghe"), h("button", { onclick: () => play(p.audio.slow) }, "🐢 Chậm")),
        input, h("div.row", {}, check), result, go);
      play(p.audio.normal);
      input.focus();
    };
    show();
  },

  async chat(ctx, body, lesson, finish) {
    let i = 0;
    const show = () => {
      const c = lesson.chat[i];
      const right = c.options[c.answer];
      const typeBox = h("div", { hidden: true });
      const go = nextBtn(i < lesson.chat.length - 1 ? "TIẾP" : "XONG", () => (++i < lesson.chat.length ? show() : finish()), true);
      const opts = c.options.map((o, k) => h("button.option", {
        onclick: () => {
          opts.forEach((b, j) => { b.disabled = true; if (j === c.answer) b.classList.add("right"); });
          if (k !== c.answer) opts[k].classList.add("wrong");
          typeBox.hidden = false;
          typeBox.querySelector("input").focus();
        },
      }, o));
      const input = h("input.typein", { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Gõ lại câu trả lời…" });
      const result = h("div");
      const check = h("button", {
        onclick: () => {
          result.replaceChildren(typedCard(analyzeTyped(right, input.value), null, right));
          go.disabled = false;
        },
      }, "Gửi");
      input.addEventListener("keydown", (e) => e.key === "Enter" && check.click());
      typeBox.append(h("p.vi", {}, c.answer_vi), input, h("div.row", {}, check), result);
      body.replaceChildren(
        h("p.muted", {}, `Tin ${i + 1}/${lesson.chat.length} · khách nhắn qua app`),
        h("div.bubble", {}, c.from),
        h("details", {}, h("summary", {}, "Xem nghĩa"), h("p.vi", {}, c.vi)),
        h("p.muted", {}, "Chọn câu trả lời phù hợp:"),
        h("div.options", {}, ...opts),
        typeBox, go);
    };
    show();
  },

  async shadow(ctx, body, lesson, finish) {
    let i = 0;
    const show = () => {
      const p = lesson.phrases[i];
      body.replaceChildren(
        h("p.muted", {}, `Câu ${i + 1}/${lesson.phrases.length} · nghe rồi nói theo thành tiếng`),
        h("img.hero", { src: p.image, alt: "" }),
        phraseBlock(p),
        h("div.row", {},
          h("button", { onclick: () => play(p.audio.slow) }, "🐢 Chậm"),
          h("button", { onclick: () => play(p.audio.normal) }, "▶ Bình thường")),
        nextBtn(i < lesson.phrases.length - 1 ? "TIẾP" : "XONG", () => (++i < lesson.phrases.length ? show() : finish())),
      );
      play(p.audio.slow).then(() => new Promise((r) => setTimeout(r, 800))).then(() => body.isConnected && play(p.audio.normal));
    };
    show();
  },

  async record(ctx, body, lesson, finish) {
    let i = 0;
    const show = () => {
      const p = lesson.phrases[i];
      const status = h("p.muted", {}, "Bấm 🎙 để thu, bấm lần nữa để dừng.");
      const mine = h("button", { disabled: true }, "▶ Giọng tôi");
      const diffBox = h("div");
      let rec = null;
      let mineUrl = null;
      const rateBtns = [];
      const stopRec = async () => {
        if (!rec) return null;
        const r = rec;
        rec = null;
        rateBtns.forEach((b) => (b.disabled = false));
        return r.stop();
      };
      stopActiveRecording = stopRec;
      const recBtn = h("button", {
        onclick: async () => {
          if (rec) {
            const blob = await stopRec();
            recBtn.textContent = "🎙 Thu lại";
            await ctx.store.putRecording(`rec:${p.id}`, blob);
            ctx.addSpoken(blob.seconds || 0);
            await ctx.save();
            mine.disabled = false;
            if (mineUrl) URL.revokeObjectURL(mineUrl);
            mineUrl = URL.createObjectURL(blob);
            mine.onclick = () => play(mineUrl);
            status.textContent = "Nghe lại giọng bạn bên cạnh giọng mẫu, rồi tự chấm.";
            return;
          }
          try {
            rec = await startRecording();
            rateBtns.forEach((b) => (b.disabled = true));
            recBtn.textContent = "⏹ Dừng";
            status.textContent = "Đang thu… hãy đọc câu trên.";
          } catch (e) {
            status.className = "warn";
            status.textContent = "Không dùng được micro. Bạn vẫn có thể nghe mẫu và tự chấm.";
            recBtn.disabled = true;
          }
        },
      }, "🎙 Thu");
      const speechOn = ctx.state.settings.speechCheck !== false;
      const speechRow = speechOn && isSpeechAvailable()
        ? h("button", {
          onclick: async (e) => {
            const btn = e.currentTarget;
            if (rec) {
              diffBox.replaceChildren(h("p.warn", {}, "Bấm ⏹ Dừng thu trước, rồi mới bấm Máy chấm."));
              return;
            }
            btn.disabled = true;
            diffBox.replaceChildren(h("p.warn", {}, "🎙 Máy đang nghe… đọc to câu trên."));
            try {
              const { transcript, confidence } = await listenDetailed("en-US");
              const r = analyzeSpeech(p.en, transcript, confidence, p.ipa);
              if (r.heard) {
                ctx.state.soundStats = recordSounds(ctx.state.soundStats || {}, r, p.ipa);
                ctx.state.speech = ctx.state.speech || {};
                ctx.state.speech[p.id] = Math.max(ctx.state.speech[p.id] || 0, r.score);
                await ctx.save();
              }
              if (body.isConnected) diffBox.replaceChildren(speechCard(r, p.ipa, ctx.state.speech?.[p.id]));
            } catch (err) {
              const denied = err.message === "not-allowed" || err.message === "service-not-allowed";
              diffBox.replaceChildren(h("p.warn", {}, denied
                ? "Chưa cho phép micro. Bấm biểu tượng ổ khóa cạnh địa chỉ trang, cho phép Micro rồi thử lại."
                : "Không nhận dạng được (máy chấm cần có mạng). Thử lại hoặc tự chấm."));
            } finally {
              btn.disabled = false;
              btn.textContent = "🗣 Chấm lại";
            }
          },
        }, "🗣 Máy chấm")
        : speechOn ? h("p.muted", {}, "Máy chấm cần trình duyệt Chrome và có mạng.") : null;
      let rated = false;
      const rate = async () => {
        if (rated) return;
        rated = true;
        await stopRec();
        if (mineUrl) URL.revokeObjectURL(mineUrl);
        ++i < lesson.phrases.length ? show() : finish();
      };
      const rb = (label) => {
        const b = h("button", { onclick: rate }, label);
        rateBtns.push(b);
        return b;
      };
      body.replaceChildren(
        h("p.muted", {}, `Câu ${i + 1}/${lesson.phrases.length}`),
        phraseBlock(p),
        h("div.row", {}, h("button", { onclick: () => play(p.audio.normal) }, "▶ Mẫu"), recBtn, mine),
        ...(speechRow ? [h("div.row", {}, speechRow)] : []),
        diffBox,
        status,
        h("p.muted", {}, "Tự chấm:"),
        h("div.row", {}, rb("😀 Tốt"), rb("🙂 Tạm"), rb("😕 Chưa")),
      );
    };
    show();
  },

  async reflex(ctx, body, lesson, finish) {
    const items = shuffle(lesson.reflex);
    const secs = ctx.state.settings.reflexSeconds;
    let i = 0;
    let timer = null;
    clearReflexTimer = () => clearInterval(timer);
    const show = async () => {
      clearInterval(timer);
      const r = items[i];
      const k = Math.floor(Math.random() * r.prompts.length);
      const count = h("p.countdown", {}, "🎧");
      const answer = h("div");
      const judge = h("div.row");
      body.replaceChildren(
        h("p.muted", {}, `Câu ${i + 1}/${items.length} · Khách nói, bạn trả lời thành tiếng`),
        count, answer, judge);
      await play(r.audio.prompts[k]);
      if (!body.isConnected) return;
      let left = secs;
      count.textContent = left;
      await new Promise((resolve) => {
        timer = setInterval(() => {
          left -= 1;
          count.textContent = left > 0 ? left : "⏰";
          if (left <= 0) { clearInterval(timer); resolve(); }
        }, 1000);
      });
      if (!body.isConnected) return;
      answer.append(h("p.muted", {}, `Khách: ${r.prompts[k]}`), h("p.en", {}, r.answer), h("p.vi", {}, r.answer_vi));
      play(r.audio.answer);
      let marked = false;
      const mark = async (ok) => {
        if (marked) return;
        marked = true;
        ctx.state.reflex.push({ lessonId: lesson.id, promptId: `${r.id}#${k}`, ok, at: Date.now() });
        await ctx.save();
        ++i < items.length ? show() : finish();
      };
      judge.append(h("button", { onclick: () => mark(true) }, "✅ Kịp"), h("button", { onclick: () => mark(false) }, "⏳ Chưa kịp"),
        h("button", { onclick: () => play(r.audio.prompts[k]) }, "🔁 Nghe lại"));
    };
    show();
  },

  async review(ctx, body, lesson, finish) {
    ensureCards(ctx, lesson);
    await renderReviewSession(ctx, body, { lessonId: lesson.id, onDone: finish });
  },

  async script(ctx, body, lesson, finish) {
    const text = formatScript(lesson);
    const area = h("textarea", { readonly: true });
    area.value = text;
    const msg = h("span.muted");
    body.append(
      h("p.muted", {}, "Kịch bản cho video của kênh. Bạn chỉnh lại theo giọng của mình trước khi quay."),
      area,
      h("div.row", {},
        h("button", { onclick: async () => { await navigator.clipboard.writeText(text); msg.textContent = " Đã sao chép"; } }, "📋 Sao chép"),
        h("button", {
          onclick: () => {
            const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
            h("a", { href: url, download: `kich-ban-${lesson.id}.txt` }).click();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
          },
        }, "⬇ Tải .txt")),
      msg,
      nextBtn("XONG BÀI", finish),
    );
  },
};
