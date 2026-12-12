// Export / import / merge of learner progress. Recordings are never exported.
const APP = "tieng-anh-tai-xe";
const VERSION = 1;
const KEYS = ["completed", "stepsDone", "cards", "activity", "reflex", "spoken", "settings", "soundStats", "speech"];

export function emptyState() {
  return {
    completed: [],
    stepsDone: {},
    cards: {},
    activity: [],
    reflex: [],
    spoken: {},
    soundStats: {},
    speech: {},
    // speechCheck replaced speechOn (off by default) so installed copies get the checker switched on.
    settings: { reflexSeconds: 5, speechCheck: true, subtitles: "both" },
  };
}

export function exportState(state, now) {
  const out = { app: APP, version: VERSION, exportedAt: now };
  for (const k of KEYS) out[k] = state[k];
  return JSON.stringify(out);
}

export function parseExport(text) {
  const bad = () => new Error("File không đúng định dạng");
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw bad();
  }
  if (!obj || obj.app !== APP || obj.version !== VERSION) throw bad();
  const state = emptyState();
  for (const k of KEYS) if (obj[k] !== undefined) state[k] = obj[k];
  const isMap = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  if (!Array.isArray(state.completed) || !Array.isArray(state.activity) || !isMap(state.cards)) throw bad();
  const num = (x) => typeof x === "number" && Number.isFinite(x);
  const validCard = (id, c) => isMap(c) && c.id === id && ["due", "interval", "ease", "reps", "lastReviewed"].every((k) => num(c[k]));
  if (!isMap(state.soundStats)) state.soundStats = {};
  if (!isMap(state.speech)) state.speech = {};
  state.soundStats = Object.fromEntries(Object.entries(state.soundStats).filter(([, t]) => isMap(t) && num(t.ok) && num(t.bad)));
  state.speech = Object.fromEntries(Object.entries(state.speech).filter(([, v]) => num(v)));
  state.cards = Object.fromEntries(Object.entries(state.cards).filter(([id, c]) => validCard(id, c)));
  return state;
}

const union = (a = [], b = []) => [...new Set([...a, ...b])];

export function mergeState(local, incoming) {
  const cards = { ...local.cards };
  for (const [id, c] of Object.entries(incoming.cards || {})) {
    if (!cards[id] || c.lastReviewed > cards[id].lastReviewed) cards[id] = c;
  }
  const stepsDone = { ...local.stepsDone };
  for (const [id, steps] of Object.entries(incoming.stepsDone || {})) stepsDone[id] = union(stepsDone[id], steps);
  const seen = new Set();
  const reflex = [...(local.reflex || []), ...(incoming.reflex || [])].filter((r) => {
    const key = `${r.promptId}|${r.at}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const spoken = { ...(local.spoken || {}) };
  for (const [day, sec] of Object.entries(incoming.spoken || {})) spoken[day] = Math.max(spoken[day] || 0, sec);
  const soundStats = { ...(local.soundStats || {}) };
  for (const [id, t] of Object.entries(incoming.soundStats || {})) {
    const c = soundStats[id] || { ok: 0, bad: 0 };
    soundStats[id] = { ok: Math.max(c.ok, t.ok), bad: Math.max(c.bad, t.bad) };
  }
  const speech = { ...(local.speech || {}) };
  for (const [id, best] of Object.entries(incoming.speech || {})) speech[id] = Math.max(speech[id] || 0, best);
  return {
    ...local,
    spoken,
    soundStats,
    speech,
    completed: union(local.completed, incoming.completed),
    activity: union(local.activity, incoming.activity),
    stepsDone,
    cards,
    reflex,
    settings: local.settings,
  };
}
