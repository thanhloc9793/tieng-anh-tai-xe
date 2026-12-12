// Home screen: today's lesson, one primary button, stats, 12-week path.
import { h, STEPS } from "../ui.js";
import { allLessons, loadedWeekNumbers, weekInfo } from "../content.js";
import { dueCards } from "../srs.js";
import { homeStatus, localDateKey, reviewFirst, streak } from "../progress.js";
import { weekCached, weekReachable, downloadWeek } from "../offline.js";
import { weakSounds } from "../feedback.js";

const TOTAL_WEEKS = 12;

function weekStatus(week, lessons, state) {
  const info = weekInfo().find((w) => w.week === week);
  const ids = lessons.filter((l) => l.week === week).map((l) => l.id);
  if (!info || !ids.length) return "○";
  const done = ids.filter((id) => state.completed.includes(id)).length;
  if (done === info.lessons && done > 0) return "●";
  const touched = ids.some((id) => (state.stepsDone[id] || []).length);
  return done || touched ? "◐" : "○";
}

export async function render(ctx, root) {
  const { state } = ctx;
  const lessons = allLessons();
  const completed = new Set(state.completed);
  const status = homeStatus({ lessons, weeks: weekInfo(), loadedWeeks: loadedWeekNumbers(), completed });
  const today = status.kind === "today" ? status.lesson : null;
  const due = dueCards(Object.values(state.cards), Date.now()).length;
  const days = streak(new Set(state.activity), localDateKey(Date.now()));
  const minutes = Math.round(Object.values(state.spoken).reduce((a, b) => a + b, 0) / 60);

  root.append(
    h("header.top", {}, h("h1", {}, "Tiếng Anh tài xế"), h("span.streak", { title: "Chuỗi ngày học" }, `🔥 ${days} ngày`)),
  );

  if (status.kind === "missing") {
    root.append(h("section.card", {}, h("p.warn", {}, `Chưa tải tuần ${status.week}`),
      h("p.muted", {}, "Tuần học này chưa có trên máy. Khi có mạng, bấm tải tuần để học được cả lúc mất mạng."),
      downloadButton(status.week)));
  } else if (status.kind === "empty") {
    root.append(h("section.card", {}, h("p", {}, "Chưa có bài học nào. Hãy chạy bước làm nội dung (pipeline) rồi tải lại trang.")));
  } else if (status.kind === "done") {
    root.append(h("section.card", {}, h("h2", {}, "Bạn đã học xong mọi bài hiện có 🎉"), h("p", {}, "Ôn thẻ hoặc dùng chế độ chỉ nghe trong lúc chờ bài mới.")));
  } else {
    const cached = await weekCached(today.week);
    const stepIdx = STEPS.filter((s) => (state.stepsDone[today.id] || []).includes(s)).length;
    const card = h("section.card.today", {},
      h("p.muted", {}, `Hôm nay: Tuần ${today.week} · Bài ${today.order}`),
      h("h2", {}, today.title_vi),
      h("img.hero", { src: today.image, alt: "", loading: "lazy" }),
      stepIdx ? h("p.muted", {}, `Đã xong ${stepIdx}/${STEPS.length} bước`) : null,
    );
    if (!cached && !(navigator.onLine && (await weekReachable(today.week)))) {
      card.append(h("p.warn", {}, "Chưa tải tuần này"), downloadButton(today.week));
    } else if (reviewFirst(due)) {
      card.append(h("button.primary", { onclick: () => ctx.go("#/review") }, "ÔN THẺ TRƯỚC"));
    } else {
      card.append(h("button.primary", { onclick: () => ctx.go(`#/lesson/${today.id}`) }, "BẮT ĐẦU HỌC"));
    }
    root.append(card);
  }

  const listenTarget = today || lessons[lessons.length - 1];
  root.append(...[
    h("section.stats", {},
      h("button.stat", { onclick: () => ctx.go("#/review"), disabled: due === 0 }, h("b", {}, due), h("span", {}, "thẻ cần ôn")),
      h("div.stat", {}, h("b", {}, minutes), h("span", {}, "phút đã nói")),
    ),
    listenTarget ? h("button.secondary", { onclick: () => ctx.go(`#/listen/${listenTarget.id}`) }, "🎧 Chế độ chỉ nghe") : null,
    weakCard(state),
    h("section.card", {},
      h("h3", {}, "Lộ trình 12 tuần"),
      h("p.path", { "aria-label": "Lộ trình" },
        ...Array.from({ length: TOTAL_WEEKS }, (_, i) => h("span", { title: `Tuần ${i + 1}` }, weekStatus(i + 1, lessons, state)))),
      h("div.weeks", {}, ...weekInfo().map((w) => weekRow(w))),
    ),
    h("nav.menu", {}, h("a", { href: "#/sounds" }, "👄 Khẩu hình các âm khó"), h("a", { href: "#/settings" }, "⚙ Cài đặt và đồng bộ")),
  ].filter(Boolean));
}

function downloadButton(week) {
  const info = weekInfo().find((w) => w.week === week);
  const mb = info ? (info.bytes / 1048576).toFixed(0) : "?";
  const status = h("span.muted");
  const btn = h("button.secondary", {
    onclick: async () => {
      btn.disabled = true;
      try {
        await downloadWeek(week, (done, total) => (status.textContent = ` ${done}/${total} file`));
        status.textContent = " ✓ Đã tải";
      } catch (e) {
        status.textContent = e.name === "QuotaExceededError" ? " Điện thoại hết dung lượng" : " Tải lỗi, thử lại sau";
        btn.disabled = false;
      }
    },
  }, `Tải tuần ${week} (${mb} MB)`);
  return h("div", {}, btn, status);
}

function weekRow(w) {
  const row = h("div.weekrow", {}, h("span", {}, `Tuần ${w.week}: ${w.lessons} bài`));
  weekCached(w.week).then((ok) => row.append(ok ? h("span.muted", {}, " ✓ dùng được khi mất mạng") : downloadButton(w.week)));
  return row;
}

function weakCard(state) {
  const weak = weakSounds(state.soundStats);
  if (!weak.length) return null;
  return h("section.card.weak", {},
    h("h3", {}, "👄 Âm cần luyện"),
    h("p.muted", {}, "Máy chấm thấy bạn hay đọc sai các âm này. Chạm để xem khẩu hình."),
    h("div.row.chips", {}, ...weak.map((id) => h("a", { href: `#/sounds/${encodeURIComponent(id)}` }, `/${id}/`))),
    h("a.earlink", { href: "#/ear" }, "🎧 Luyện tai các âm này"));
}
