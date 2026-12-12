// State schema, progress backup export/import, and curriculum data URL mapping.

const APP_ID = "duong-ban-xu";

export function emptyState() {
  return {
    v: 1,
    stage: 1,
    lessonDay: 1,
    soundsDoneOn: null,
    secs: {},
    understoodSecs: 0,
    sourceSecs: {},
    sourcePos: {},
    kindSecs: {},
    cards: {},
    ear: {},
    pron: {},
    azureSecs: {},
    tests: [],
    recordings: {},
    journal: [],
    talkLog: [],
    courseDone: false,
    settings: { azureKey: "", azureRegion: "" },
  };
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function exportProgress(state, now = Date.now()) {
  const safeState = {
    ...state,
    settings: { ...(isPlainObject(state?.settings) ? state.settings : {}), azureKey: "" },
  };
  return JSON.stringify({
    app: APP_ID,
    exportedAt: new Date(now).toISOString(),
    state: safeState,
  });
}

export function importProgress(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("bad-backup");
  }
  if (!isPlainObject(parsed) || parsed.app !== APP_ID || !isPlainObject(parsed.state) || parsed.state.v !== 1) {
    throw new Error("bad-backup");
  }

  const base = emptyState();
  const saved = parsed.state;
  const merged = {};

  for (const key of Object.keys(base)) {
    const defVal = base[key];
    const inVal = saved[key];
    if (inVal === undefined) {
      merged[key] = defVal;
    } else if (Array.isArray(defVal)) {
      merged[key] = Array.isArray(inVal) ? [...inVal] : defVal;
    } else if (isPlainObject(defVal)) {
      merged[key] = isPlainObject(inVal) ? { ...defVal, ...inVal } : defVal;
    } else {
      merged[key] = inVal;
    }
  }

  merged.settings = {
    ...base.settings,
    ...(isPlainObject(merged.settings) ? merged.settings : {}),
    azureKey: "",
  };

  return merged;
}

export function dataUrl(path) {
  return path.replace(/^curriculum\/native\//, "data/");
}
