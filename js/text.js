// Word diff for speech check and the video-script text. Pure functions.
export const norm = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");

export function diffWords(expected, heard) {
  const exp = expected.split(/\s+/).filter(Boolean);
  const a = exp.map(norm);
  const b = heard.split(/\s+/).map(norm).filter(Boolean);
  // LCS table, then walk back to mark matched expected words.
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ok = new Array(a.length).fill(false);
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { ok[i] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return exp.map((word, k) => ({ word, ok: ok[k] }));
}

export function formatScript(lesson) {
  const s = lesson.script;
  return [
    `CÂU CHÍNH: ${s.main}`,
    ...s.examples.map((e, k) => `VÍ DỤ ${k + 1}: ${e}`),
    `GIẢI THÍCH: ${s.explain_vi}`,
    `NHẮC LẠI: ${s.repeat}`,
    "",
    "HỘI THOẠI (phụ đề Anh / Việt):",
    ...lesson.dialogue.map((d) => `${d.speaker === "driver" ? "Tài xế" : "Khách"}: ${d.en} / ${d.vi}`),
  ].join("\n");
}

// Typed answer check for dictation and chat: every expected word present in order, no extra words.
export function checkTyped(expected, typed) {
  const words = diffWords(expected, typed);
  const typedCount = typed.split(/\s+/).map(norm).filter(Boolean).length;
  return { ok: words.every((w) => w.ok) && typedCount === words.length, words };
}

// The 4 longest phrases (by word count), kept in lesson order.
export function dictationPicks(phrases, n = 4) {
  const ranked = phrases.map((p, i) => ({ p, i, len: p.en.split(/\s+/).length }))
    .sort((a, b) => b.len - a.len || a.i - b.i)
    .slice(0, n)
    .sort((a, b) => a.i - b.i);
  return ranked.map((x) => x.p);
}

export function scrambled(sentence, rand = Math.random) {
  const words = sentence.split(/\s+/).filter(Boolean);
  for (let tries = 0; tries < 10; tries++) {
    const out = [...words];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    if (out.join(" ") !== words.join(" ") || words.length < 2) return out;
  }
  return [...words.slice(1), words[0]];
}

export function isOrderCorrect(selected, sentence) {
  return selected.join(" ") === sentence.split(/\s+/).filter(Boolean).join(" ");
}
