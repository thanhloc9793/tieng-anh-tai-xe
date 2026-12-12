// Scoring and Vietnamese feedback for spoken and typed answers. Pure functions.
// Speech scores come from what the browser's recognizer heard, not from phoneme analysis,
// so they approximate clarity; the UI says so.
import { norm } from "./text.js";
import { soundsInIpa, SOUND_ORDER } from "./mouth.js";

function distance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

// Align expected words with heard words. Returns one entry per expected word plus extras.
function align(expected, heardText) {
  const exp = expected.split(/\s+/).filter(Boolean);
  const a = exp.map(norm);
  const raw = heardText.split(/\s+/).map(norm).filter(Boolean);
  // Recognizers sometimes split compounds ("high way"): rejoin when that forms an expected word.
  const wanted = new Set(a);
  const b = [];
  for (let k = 0; k < raw.length; k++) {
    if (k + 1 < raw.length && !wanted.has(raw[k]) && wanted.has(raw[k] + raw[k + 1])) b.push(raw[k] + raw[++k]);
    else b.push(raw[k]);
  }
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const words = new Array(exp.length);
  const extra = [];
  let gapE = [], gapH = [];
  // Inside a gap, pair words in order by closeness (small edit-distance alignment).
  const flush = () => {
    const m = gapE.length, n = gapH.length;
    const sub = (x, y) => Math.min(1, distance(a[gapE[x]], b[gapH[y]]) / Math.max(a[gapE[x]].length, b[gapH[y]].length));
    const dpg = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let x = 1; x <= m; x++) dpg[x][0] = x * 0.6;
    for (let y = 1; y <= n; y++) dpg[0][y] = y * 0.6;
    for (let x = 1; x <= m; x++)
      for (let y = 1; y <= n; y++)
        dpg[x][y] = Math.min(dpg[x - 1][y] + 0.6, dpg[x][y - 1] + 0.6, dpg[x - 1][y - 1] + sub(x - 1, y - 1));
    let x = m, y = n;
    const extraRev = [];
    while (x > 0 || y > 0) {
      if (x > 0 && y > 0 && Math.abs(dpg[x][y] - (dpg[x - 1][y - 1] + sub(x - 1, y - 1))) < 1e-9) { words[gapE[x - 1]] = { heard: b[gapH[y - 1]] }; x--; y--; }
      else if (x > 0 && Math.abs(dpg[x][y] - (dpg[x - 1][y] + 0.6)) < 1e-9) { words[gapE[x - 1]] = { heard: null }; x--; }
      else { extraRev.push(b[gapH[y - 1]]); y--; }
    }
    extra.push(...extraRev.reverse());
    gapE = [];
    gapH = [];
  };
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { flush(); words[i] = { heard: b[j], same: true }; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) gapE.push(i++);
    else gapH.push(j++);
  }
  while (i < a.length) gapE.push(i++);
  while (j < b.length) gapH.push(j++);
  flush();
  return { exp, a, words, extra, heardCount: b.length };
}

const VOWELS = /[aeiou]/;

function classify(expected, heard, kind) {
  if (heard === null) return { status: "missing", credit: 0 };
  if (heard === expected) return { status: "ok", credit: 1 };
  if (kind === "speech" && expected.startsWith(heard) && expected.length - heard.length <= 2 && heard.length >= 2
    && !VOWELS.test(expected.slice(heard.length))) {
    return { status: "dropFinal", credit: 0.5 };
  }
  const d = distance(expected, heard);
  const close = expected.length >= 4 ? d <= Math.max(1, Math.floor(expected.length / 4)) : d <= 1 && expected.length >= 3;
  return close ? { status: kind === "typed" ? "misspelled" : "close", credit: 0.5 } : { status: "wrong", credit: 0 };
}

function analyze(expected, text, kind) {
  const al = align(expected, text);
  const words = al.exp.map((word, k) => {
    const w = al.words[k];
    const c = classify(al.a[k], w.heard, kind);
    return { word, bare: word.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ""), status: c.status, credit: c.credit, heard: w.heard };
  });
  const credit = words.reduce((s, w) => s + w.credit, 0);
  const wordScore = Math.round((credit / (words.length + al.extra.length * 0.5)) * 100);
  return { words, extra: al.extra, wordScore, heardCount: al.heardCount };
}

export function verdict(score) {
  if (score >= 90) return { label: "Rất tốt", tone: "good" };
  if (score >= 70) return { label: "Khá tốt", tone: "good" };
  if (score >= 40) return { label: "Tạm được", tone: "warn" };
  return { label: "Cần luyện thêm", tone: "bad" };
}

// Hard sounds in the words that were not heard correctly, using the phrase's ipa map { word: "/ipa/" }.
export function soundsForWords(wordList, ipaMap) {
  const byWord = new Map(Object.entries(ipaMap || {}).map(([w, ipa]) => [norm(w), ipa]));
  const seen = new Set();
  for (const w of wordList) for (const s of soundsInIpa(byWord.get(norm(w)))) seen.add(s);
  return SOUND_ORDER.filter((s) => seen.has(s));
}

export function analyzeSpeech(expected, heard, confidence = null, ipaMap = {}) {
  const base = analyze(expected, heard || "", "speech");
  const allOk = base.words.every((w) => w.status === "ok") && base.extra.length === 0;
  let score = base.wordScore;
  if (allOk && typeof confidence === "number" && confidence >= 0 && confidence <= 1) score = Math.round(85 + 15 * confidence);
  else if (allOk) score = 100;
  const bad = base.words.filter((w) => w.status !== "ok");
  const comments = [];
  if (!base.heardCount) {
    comments.push("Máy không nghe được gì. Nói to hơn, đưa điện thoại gần miệng hơn và thử lại.");
  } else {
    comments.push(`${verdict(score).label}. ${score >= 90 ? "Máy nghe ra đúng cả câu." : score >= 70 ? "Còn vài từ chưa rõ." : "Nghe lại giọng mẫu, đọc chậm rồi nối lại."}`);
    for (const w of bad) {
      if (w.status === "missing") comments.push(`Máy không nghe thấy từ "${w.bare}".`);
      else if (w.status === "dropFinal") comments.push(`"${w.bare}": máy nghe là "${w.heard}", bạn đã bỏ mất âm cuối. Nhớ bật hơi âm cuối.`);
      else comments.push(`"${w.bare}" bị nghe thành "${w.heard}".`);
    }
    if (base.extra.length) comments.push(`Máy nghe thừa: ${base.extra.map((e) => `"${e}"`).join(", ")}.`);
  }
  return {
    score: base.heardCount ? score : 0,
    words: base.words,
    extra: base.extra,
    comments,
    sounds: soundsForWords(bad.map((w) => w.bare), ipaMap).slice(0, 3),
    heard: heard || "",
  };
}

export function analyzeTyped(expected, typed) {
  const base = analyze(expected, typed || "", "typed");
  const exactAll = base.words.every((w) => w.status === "ok") && base.extra.length === 0;
  const comments = [];
  for (const w of base.words) {
    if (w.status === "missing") comments.push(`Thiếu từ "${w.bare}".`);
    else if (w.status === "misspelled") comments.push(`Sai chính tả: bạn viết "${w.heard}", đúng là "${w.bare}".`);
    else if (w.status === "wrong") comments.push(`"${w.heard}" chưa đúng, từ cần viết là "${w.bare}".`);
  }
  if (base.extra.length) comments.push(`Thừa từ: ${base.extra.map((e) => `"${e}"`).join(", ")}.`);
  const raw = (typed || "").trim();
  const tips = [];
  if (raw && /(^|\s)i(\s|'|$)/.test(raw)) tips.push('Chữ "I" (tôi) luôn viết hoa.');
  if (raw && /^[a-z]/.test(raw)) tips.push("Chữ cái đầu câu nên viết hoa.");
  return { ok: exactAll, score: base.wordScore, words: base.words, extra: base.extra, comments, tips };
}

// Per-sound tally: every hard sound in a word counts once per attempt.
export function recordSounds(stats, analysis, ipaMap) {
  const byWord = new Map(Object.entries(ipaMap || {}).map(([w, ipa]) => [norm(w), ipa]));
  for (const w of analysis.words) {
    for (const s of soundsInIpa(byWord.get(norm(w.word)))) {
      const t = (stats[s] = stats[s] || { ok: 0, bad: 0 });
      if (w.status === "ok") t.ok++;
      else t.bad++;
    }
  }
  return stats;
}

// Sounds missed in at least 40% of at least 3 attempts, worst first.
export function weakSounds(stats, limit = 4) {
  return Object.entries(stats || {})
    .map(([id, t]) => ({ id, ...t, total: t.ok + t.bad, rate: t.bad / (t.ok + t.bad || 1) }))
    .filter((s) => s.total >= 3 && s.rate >= 0.4 && SOUND_ORDER.includes(s.id))
    .sort((a, b) => b.rate - a.rate || b.bad - a.bad)
    .slice(0, limit)
    .map((s) => s.id);
}
