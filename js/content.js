// Loads the content index and week manifests built by pipeline/build.py.
let index = { weeks: [] };
const weeks = new Map();

export async function loadIndex() {
  try {
    const r = await fetch("content/index.json", { cache: "no-cache" });
    if (r.ok) index = await r.json();
  } catch {
    /* offline and never cached: keep last index */
  }
  return index;
}

export async function loadWeek(n) {
  if (weeks.has(n)) return weeks.get(n);
  const entry = index.weeks.find((w) => w.week === n);
  if (!entry) return null;
  try {
    const r = await fetch(`content/${entry.manifest}`);
    if (!r.ok) return null;
    const man = await r.json();
    weeks.set(n, man);
    return man;
  } catch {
    return null;
  }
}

export async function loadAllWeeks() {
  await Promise.all(index.weeks.map((w) => loadWeek(w.week)));
}

export function allLessons() {
  return [...weeks.values()].flatMap((m) => m.lessons).sort((a, b) => a.week - b.week || a.order - b.order);
}

export function findLesson(id) {
  return allLessons().find((l) => l.id === id) ?? null;
}

export function weekInfo() {
  return index.weeks;
}

export function loadedWeekNumbers() {
  return new Set(weeks.keys());
}
