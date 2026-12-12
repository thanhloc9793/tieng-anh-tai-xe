// Stage-specific course data: stage 2 files load only for learners who reached stage 2.

export async function loadStageData(stage, fetchJson) {
  if (!(stage >= 2)) return { s2: null };
  const s2 = await loadS2(fetchJson);
  if (stage === 3) return { ...s2, s3: await loadReading(3, fetchJson) };
  if (stage >= 4) {
    // Stage 3 stays loaded: its sentence cards keep coming up in review.
    const [s3, s4, s5] = await Promise.all([loadReading(3, fetchJson), loadReading(4, fetchJson), stage >= 5 ? loadS5(fetchJson) : null]);
    return s5 ? { ...s2, s3, s4, s5 } : { ...s2, s3, s4 };
  }
  return s2;
}

// Stage 3 and 4 share one layout: letter sequence, stories, talk, listening, icons and word timings.
async function loadReading(n, fetchJson) {
  const base = `data/s${n}`;
  const [gpc, stories, talk, listening, embed, icons, timing, patterns] = await Promise.all([
    fetchJson(`${base}/gpc.json`),
    fetchJson(`${base}/stories.json`),
    fetchJson(`${base}/talk.json`),
    fetchJson(`${base}/listening.json`),
    fetchJson(`${base}/listening_embed.json`),
    fetchJson(`${base}/media/icons.json`),
    fetchJson(`${base}/media/timing.json`),
    n >= 4 ? fetchJson(`${base}/patterns.json`) : null,
  ]);
  return { gpc, stories, talk, listening, embed, icons, timing, patterns };
}

// Stage 5: the table of contents and shared files; each book loads when its day comes (book5.js loadBook).
async function loadS5(fetchJson) {
  const [units, patterns, listening, embed, exam] = await Promise.all([
    fetchJson("data/s5/units.json"),
    fetchJson("data/s5/patterns.json"),
    fetchJson("data/s5/listening.json"),
    fetchJson("data/s5/listening_embed.json"),
    fetchJson("data/s5/exit_test.json"),
  ]);
  return { units, patterns, listening, embed, exam };
}

async function loadS2(fetchJson) {
  const [words, qa, linking, listening, embed, icons] = await Promise.all([
    fetchJson("data/s2/words.json"),
    fetchJson("data/s2/qa.json"),
    fetchJson("data/s2/linking.json"),
    fetchJson("data/s2/listening.json"),
    fetchJson("data/s2/listening_embed.json"),
    fetchJson("data/s2/media/icons.json"),
  ]);
  return { s2: { words, qa, linking, listening, embed, icons } };
}

// Point the shared listening fields at the stage's own sources.
export function applyStageData(data, stageData, stage) {
  const out = { ...data, s1Listening: data.s1Listening || data.listening, s1Embed: data.s1Embed || data.embed, ...stageData };
  const top = stage >= 5 && stageData.s5 ? stageData.s5 : stage >= 4 && stageData.s4 ? stageData.s4 : stage >= 3 ? stageData.s3 : null;
  if (top) {
    out.listening = top.listening;
    out.embed = top.embed;
  } else if (stage >= 2 && stageData.s2) {
    out.listening = stageData.s2.listening;
    out.embed = stageData.s2.embed;
  } else {
    out.listening = out.s1Listening;
    out.embed = out.s1Embed;
  }
  return out;
}
