// End-of-stage exit test scoring, retest cooldown, and stage progression.

export const WAIT_MS = 7 * 86400000;

export function scoreExam({ discAnswers = [], compAnswers = [] }, examJson) {
  const disc = discAnswers.length > 0 ? discAnswers.filter(Boolean).length / discAnswers.length : 0;
  const comp = compAnswers.length > 0 ? compAnswers.filter(Boolean).length / compAnswers.length : 0;
  const passed =
    disc >= examJson.discrimination.pass_ratio && comp >= examJson.comprehension.pass_ratio;
  return { disc, comp, passed };
}

export function scoreExam2({ compAnswers = [], qaAnswers = [] }, exam) {
  const ratio = (arr) => (arr.length > 0 ? arr.filter(Boolean).length / arr.length : 0);
  const comp = ratio(compAnswers);
  const qa = ratio(qaAnswers);
  const passed = comp >= exam.comprehension.pass_ratio && qa >= exam.qa.pass_ratio;
  return { comp, qa, passed };
}

// Stage 3: share of exit words read at min_score or more; retell share of key ideas and sentence count come from the view.
export function scoreExam3({ wordScores = [], retell = 0, sentences = 0 }, exam) {
  const okWords = wordScores.filter((s) => Number(s) >= exam.reading.min_score).length;
  const read = wordScores.length > 0 ? okWords / wordScores.length : 0;
  const passed = read >= exam.reading.pass_ratio && retell >= exam.retell.pass_ratio && sentences >= exam.retell.min_sentences;
  return { read, retell, sentences, passed };
}

// Stage 4: average pronunciation and fluency over the read pages, comprehension share, then the two-turn talk.
export function scoreExam4({ pages = [], answers = [], words = 0, ideas = 0, sentences = 0 }, exam) {
  const avg = (k) => (pages.length ? pages.reduce((n, p) => n + (Number(p[k]) || 0), 0) / pages.length : 0);
  const pron = avg("pron");
  const fluency = avg("fluency");
  const comp = answers.length ? answers.filter(Boolean).length / answers.length : 0;
  const r = exam.reading;
  const s = exam.speaking;
  const passed = pron >= r.min_pron && fluency >= r.min_fluency && comp >= r.pass_ratio
    && words >= s.min_words && ideas >= s.pass_ratio && sentences >= s.min_sentences;
  return { pron, fluency, comp, words, ideas, sentences, passed };
}

// Stage 5 milestone: listening and reading shares, read-aloud scores, the writing report, the two-turn opinion talk.
export function scoreExam5({ listen = [], read = [], pron = 0, fluency = 0, write = null, words = 0, ideas = 0, sentences = 0 }, exam) {
  const ratio = (arr) => (arr.length ? arr.filter(Boolean).length / arr.length : 0);
  const t = exam.thresholds;
  const listening = ratio(listen);
  const reading = ratio(read);
  const w = write || { words: 0, oddRate: 1, sentences: 0, connectors: [] };
  const parts = {
    listen: listening >= t.listening,
    read: reading >= t.reading && pron >= t.pron && fluency >= t.fluency,
    write: w.words >= t.write_words && w.oddRate <= t.write_odd && w.sentences >= t.write_sentences && w.connectors.length >= t.write_connectors,
    speak: words >= t.speak_words && ideas >= t.speak_ideas && sentences >= t.speak_sentences,
  };
  return { listening, reading, pron, fluency, writeWords: w.words, words, ideas, sentences, parts, passed: Object.values(parts).every(Boolean) };
}

export function speakingWords(sounds) {
  return (sounds || [])
    .map((s) => s?.examples?.[0]?.word)
    .filter((w) => typeof w === "string" && w.length > 0);
}

export function retestAllowed(state, now = Date.now()) {
  const stageTests = (state?.tests || []).filter((t) => t.stage === state.stage);
  if (stageTests.length === 0) return true;
  const last = stageTests[stageTests.length - 1];
  if (last.passed) return true;
  return now - last.at >= WAIT_MS;
}

export function recordExam(state, result, now = Date.now()) {
  // Keep every numeric score: stage 1 has disc and comp, stage 2 has comp and qa.
  const entry = { at: now, stage: state.stage };
  for (const [k, v] of Object.entries(result || {})) {
    if (typeof v === "number" && Number.isFinite(v)) entry[k] = v;
  }
  entry.passed = Boolean(result.passed);
  const tests = [...(state.tests || []), entry];
  // Stage 5 is the last: passing its milestone marks the course done and the learner keeps reading.
  if (entry.passed && state.stage >= 5) return { ...state, tests, courseDone: true };
  if (entry.passed) {
    return {
      ...state,
      stage: state.stage + 1,
      lessonDay: 1,
      soundsDoneOn: null,
      tests,
    };
  }
  return {
    ...state,
    tests,
  };
}
