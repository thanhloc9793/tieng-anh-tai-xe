// Today's lesson, streak and simple stats. Pure functions.
export const REVIEW_FIRST_AT = 20;

const pad = (n) => String(n).padStart(2, "0");

export function localDateKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function prevKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d - 1, 12); // noon avoids DST edges
  return localDateKey(date.getTime());
}

export function todayLesson(lessons, completed) {
  const sorted = [...lessons].sort((a, b) => a.week - b.week || a.order - b.order);
  return sorted.find((l) => !completed.has(l.id)) ?? null;
}

export function streak(activityDays, todayKey) {
  let key = activityDays.has(todayKey) ? todayKey : prevKey(todayKey);
  let n = 0;
  while (activityDays.has(key)) {
    n += 1;
    key = prevKey(key);
  }
  return n;
}

export function reviewFirst(dueCount) {
  return dueCount >= REVIEW_FIRST_AT;
}

export function reflexRate(results) {
  if (!results.length) return 0;
  return results.filter((r) => r.ok).length / results.length;
}

// What the home screen should show. weeks: index entries; loadedWeeks: week numbers whose manifest loaded.
export function homeStatus({ lessons, weeks, loadedWeeks, completed }) {
  if (!weeks.length) return { kind: "empty" };
  const today = todayLesson(lessons, completed);
  const limit = today ? today.week : Infinity;
  const missing = [...weeks].sort((a, b) => a.week - b.week).find((w) => !loadedWeeks.has(w.week) && w.week <= limit);
  if (missing) return { kind: "missing", week: missing.week };
  return today ? { kind: "today", lesson: today } : { kind: "done" };
}
