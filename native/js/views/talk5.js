// Stage 5 speaking. Days 1-4: retell the chapter (60 s) and answer an opinion question (60 s).
// Day 5: two 60-second turns retelling the whole book. Also: log minutes spent talking with real people.
import { localDate } from "../plan.js";
import { contentDay } from "../phonics.js";
import { activityTimer, recordButton } from "../kit.js";
import { dayInfo, loadBook, wpmTarget } from "../book5.js";
import { retellTake, monologueScore, RETELL_PASS } from "./talk.js";
import { normalize } from "../qa.js";
import { h } from "../ui.js";

async function fetchJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`fetch-${res.status}:${path}`);
  return res.json();
}

const REASONS = ["because", "so", "i think", "i believe", "the reason", "that's why", "for example"];
export function givesReason(text) {
  const t = ` ${normalize(text)} `;
  return REASONS.some((r) => t.includes(` ${r} `));
}

// Minutes of real conversation count as speaking time for the day.
export function logTalk(state, minutes, todayKey) {
  const secs = { ...(state.secs || {}) };
  secs[todayKey] = { ...(secs[todayKey] || {}), speak: (secs[todayKey]?.speak || 0) + minutes * 60 };
  return { ...state, secs, talkLog: [...(state.talkLog || []), { day: todayKey, minutes }] };
}

export async function render(ctx, root) {
  const day = contentDay(ctx.state, localDate());
  const { unit, chapter } = dayInfo(day);
  const target = wpmTarget(unit);
  const timer = activityTimer(ctx, "speak");
  const stageEl = h("div", {});
  let destroyed = false;
  let recBtn = null;
  root.append(h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Nói"), h("span", {})), stageEl);
  const show = (...nodes) => stageEl.replaceChildren(h("section.card", {}, ...nodes.filter(Boolean)), realTalkCard());
  const cleanup = () => {
    destroyed = true;
    timer.stop();
    recBtn?.cancel();
    ctx.save().catch(() => {});
  };

  let book;
  try {
    book = await loadBook(unit, fetchJson);
  } catch {
    show(h("p.bad", {}, "Không tải được bài. Kiểm tra mạng rồi mở lại."));
    return cleanup;
  }
  const ch = book.chapters.find((c) => c.n === chapter);

  function realTalkCard() {
    const input = h("input", { type: "number", min: "1", max: "240", inputmode: "numeric", placeholder: "phút", style: "width:100%;font:inherit;padding:10px;" });
    const status = h("div", {});
    return h("section.card", {},
      h("h2", {}, "Nói với người thật"),
      h("p.muted", {}, "Nói chuyện tiếng Anh với người bản xứ (bạn bè, khách, lớp miễn phí) cũng tính vào phút Nói. App không ghi âm phần này."),
      input,
      h("button.secondary", {
        type: "button",
        onclick: async () => {
          const m = Math.round(Number(input.value));
          if (!(m >= 1 && m <= 240)) return status.replaceChildren(h("p.bad", {}, "Nhập số phút từ 1 đến 240."));
          ctx.state = logTalk(ctx.state, m, localDate());
          await ctx.save();
          input.value = "";
          status.replaceChildren(h("p.good", {}, `Đã ghi ${m} phút.`));
        },
      }, "Ghi phút"),
      status,
    );
  }

  // One 60-second turn scored by words a minute and the share of key ideas.
  function turn({ title, hint, keys, turns, onNext, nextLabel, reason }) {
    const result = h("div", {});
    recBtn = recordButton({
      maxSecs: 60,
      onError: (msg) => result.replaceChildren(h("p.bad", {}, msg)),
      onBlob: async (blob) => {
        const r = await retellTake({ ctx, blob, story: { retell_keys: keys } });
        if (destroyed) return;
        if (r.status === "self") return result.replaceChildren(h("p", {}, "Chưa có khóa Azure: tự nghe lại bản ghi."), next([]));
        if (r.status === "error") return result.replaceChildren(h("p.warn", {}, r.message));
        const all = [...turns, { text: r.said, seconds: r.seconds }];
        const s = monologueScore(all, keys);
        result.replaceChildren(...[
          h("p", { style: "font-size:20px;font-weight:800;" }, `${s.words} từ · ${s.wpm} từ/phút (mốc ${target}) · ý: ${Math.round(s.ideas * 100)}%`),
          reason ? h(givesReason(r.said) ? "p.good" : "p.warn", {}, givesReason(r.said) ? "Có nêu lý do." : "Nhớ nêu lý do: because…, I think…, so…") : null,
          h(s.wpm >= target && (reason || s.ideas >= RETELL_PASS) ? "p.good" : "p.muted", {}, s.wpm >= target ? "Đủ nhanh." : "Nói liền hơn, ít dừng hơn."),
          h("p.muted", {}, `Azure nghe được: ${r.said}`),
          next(all),
        ].filter(Boolean));
      },
    });
    const next = (all) => h("button.primary", { type: "button", onclick: () => onNext(all) }, nextLabel);
    show(h("p.muted", {}, title), h("p", { style: "font-size:20px;" }, hint),
      keys?.length && !reason ? h("p.muted", {}, `Gợi ý: ${keys.join(" · ")}`) : null,
      recBtn, result, next(turns));
  }

  function done() {
    show(h("p", {}, "Xong phần nói hôm nay."), h("a.primary", { href: "#/" }, "Về Hôm nay"));
  }

  if (!ch) show(h("p.bad", {}, "Không tìm thấy bài của hôm nay."));
  else if (chapter === 5) {
    const second = (turns) => turn({ title: "Kể lại cả sách · lượt 2/2 (tối đa 60 giây)", hint: "Kể tiếp phần sau của sách.", keys: book.keys, turns, onNext: done, nextLabel: "Xong" });
    turn({ title: "Kể lại cả sách · lượt 1/2 (tối đa 60 giây)", hint: `Kể lại "${book.title}" từ đầu.`, keys: book.keys, turns: [], onNext: second, nextLabel: "Nói tiếp lượt 2" });
  } else {
    const opinion = () => turn({ title: "Ý kiến của bạn (tối đa 60 giây)", hint: book.opinion[chapter - 1], keys: [], turns: [], onNext: done, nextLabel: "Xong", reason: true });
    turn({ title: `Kể lại chương ${chapter} (tối đa 60 giây)`, hint: `Kể lại "${ch.title}" bằng lời của bạn.`, keys: ch.retell_keys, turns: [], onNext: opinion, nextLabel: "Tiếp: ý kiến" });
  }
  return cleanup;
}
