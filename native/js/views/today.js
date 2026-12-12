// Today screen: daily progress header, morning/afternoon plan rows, test and settings links.
import { localDate, unitForDay, dayPlan, totalHours, testOpen } from "../plan.js";
import { reviewQueue } from "../queue.js";
import { S3_DAYS, unitOfDay } from "../phonics.js";
import { S5_DAYS, dayInfo } from "../book5.js";

const S4_DAYS = 350;
import { h, fmtHours, routeFor, activityLabel } from "../ui.js";

const S2_DAYS = 150;

function firstSentence(text) {
  if (!text) return "";
  const idx = text.indexOf(".");
  return (idx >= 0 ? text.slice(0, idx) : text).trim();
}

function headerFocus(ctx) {
  if (ctx.state.stage === 5) {
    const { unit, chapter } = dayInfo(ctx.state.lessonDay);
    const u = (ctx.data.s5?.units?.items || []).find((x) => x.unit === unit);
    return { label: u ? `${u.title}, chương ${chapter}` : "Đọc sách", ipa: null };
  }
  if (ctx.state.stage === 3 || ctx.state.stage === 4) {
    const unit = (ctx.data[`s${ctx.state.stage}`]?.gpc?.units || []).find((u) => u.n === unitOfDay(ctx.state.lessonDay));
    return { label: unit ? firstSentence(unit.focus_vi) : "Ôn tập", ipa: null };
  }
  if (ctx.state.stage === 2) {
    const unitN = Math.ceil(ctx.state.lessonDay / 5);
    const unit = (ctx.data.s2?.words?.units || []).find((u) => u.n === unitN);
    return { label: unit ? unit.topic_vi : "Ôn tập", ipa: null };
  }
  const { sequence, sounds } = ctx.data;
  const info = unitForDay(sequence, ctx.state.lessonDay);
  if (!info) {
    return { label: "Ôn âm yếu", ipa: null };
  }
  const { unit } = info;
  if (Array.isArray(unit.new) && unit.new.length > 0) {
    const firstIpa = unit.new[0];
    const sound = (sounds || []).find((s) => s.ipa === firstIpa);
    return {
      label: sound ? sound.name_vi : "",
      ipa: sound ? sound.ipa : firstIpa,
    };
  }
  return {
    label: firstSentence(unit.focus_vi),
    ipa: null,
  };
}

function renderRow(row, reviewCount, stage) {
  const done = row.doneMin >= row.targetMin;
  const pct = row.targetMin > 0 ? Math.min(100, Math.round((row.doneMin / row.targetMin) * 100)) : 0;
  const baseLabel = activityLabel(stage, row.activity);
  const label = row.activity === "review" ? `${baseLabel} (${reviewCount} thẻ)` : baseLabel;
  const route = routeFor(stage, row.activity);

  return h("a.row" + (done ? ".done" : ""), { href: `#/${route}` },
    h("div.row-head", {},
      h("span.row-check", {}, done ? "✓" : "○"),
      h("span.row-label", {}, label),
      h("span.row-min", {}, `${row.doneMin}/${row.targetMin}'`),
    ),
    h("div.bar", {}, h("span", { style: `width:${pct}%` })),
  );
}

export function render(ctx, root) {
  const stage = ctx.state.stage;
  if (stage > 5) {
    root.append(
      h("header", {}, h("h1", {}, `GĐ${stage}`)),
      h("section.card", {}, h("p", {}, `Bạn đã qua GĐ${stage - 1}. Giai đoạn ${stage} sắp có.`)),
      h("nav.menu", {}, h("a", { href: "#/settings" }, "Cài đặt")),
    );
    return;
  }
  const stageEntry = ctx.data.stages[stage - 1] || ctx.data.stages[0];
  const totalDays = stage === 5 ? S5_DAYS : stage === 4 ? S4_DAYS : stage === 3 ? S3_DAYS : stage === 2 ? S2_DAYS : ctx.data.sequence.total_days;
  const focus = headerFocus(ctx);
  const totalH = fmtHours(totalHours(ctx.state));
  const understoodH = fmtHours((ctx.state.understoodSecs || 0) / 3600);
  const todayKey = localDate();
  const secsToday = ctx.state.secs?.[todayKey] || {};
  const rows = dayPlan(stageEntry, secsToday);
  const morning = rows.filter((r) => r.session === "morning");
  const afternoon = rows.filter((r) => r.session === "afternoon");
  const reviewCount = reviewQueue(ctx.state, ctx.data).length;

  // DOM append() prints null as text, so drop the optional parts first.
  root.append(...[
    h("header", {},
      h("h1", {}, `GĐ${ctx.state.stage} · Ngày ${ctx.state.lessonDay}/${totalDays} · ${focus.label}`),
      focus.ipa ? h("p.lookup", {}, `Ký hiệu tra cứu: /${focus.ipa}/`) : null,
      h("p.muted", {}, `Tổng: ${totalH} giờ / ${stageEntry.hours[1]}   Nghe hiểu được: ${understoodH} giờ`),
    ),
    ctx.state.courseDone
      ? h("section.card", {}, h("p.good", {}, "Bạn đã hoàn thành giáo trình Đường bản xứ. Cứ đọc, nghe, viết và nói tiếp mỗi ngày."))
      : null,
    stage === 5 ? h("nav.menu", {}, h("a", { href: "#/journal" }, "Bài đã viết")) : null,
    morning.length > 0
      ? h("section.card", {},
        h("h3", {}, "Buổi sáng (~60')"),
        ...morning.map((r) => renderRow(r, reviewCount, stage)),
      )
      : null,
    afternoon.length > 0
      ? h("section.card", {},
        h("h3", {}, "Buổi chiều (~60')"),
        ...afternoon.map((r) => renderRow(r, reviewCount, stage)),
      )
      : null,
    testOpen(ctx.state, ctx.data.stages)
      ? h("a.primary", { href: `#/${routeFor(stage, "test")}` }, activityLabel(stage, "test"))
      : null,
    h("nav.menu", {}, h("a", { href: "#/settings" }, "Cài đặt")),
  ].filter(Boolean));
}
