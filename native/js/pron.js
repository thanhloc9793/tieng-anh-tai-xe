// Pronunciation scoring: Azure IPA mapping, r-colour merging, quota checks, and take scoring.

import { assess, toWav16k } from "./azure.js";
import { localDate } from "./plan.js";

export const COURSE_IPA = [
  "p", "b", "t", "d", "k", "ɡ", "f", "v", "θ", "ð", "s", "z",
  "ʃ", "ʒ", "h", "tʃ", "dʒ", "m", "n", "ŋ", "l", "r", "w", "j",
  "i", "ɪ", "eɪ", "ɛ", "æ", "ɑ", "ɔ", "oʊ", "ʊ", "u", "ʌ", "ə",
  "ɚ", "aɪ", "aʊ", "ɔɪ", "ɪr", "ɛr", "ɑr", "ɔr",
];

const COURSE_SET = new Set(COURSE_IPA);
const VOWELS = new Set(COURSE_IPA.slice(24));

const ALIASES = {
  "ɹ": "r",
  "ɝ": "ɚ",
  "g": "ɡ",
  "ʧ": "tʃ",
  "ʤ": "dʒ",
  "ɒ": "ɑ",
  "iː": "i",
  "uː": "u",
};

const R_COLOURED = {
  "ɪ": "ɪr",
  "i": "ɪr",
  "ɛ": "ɛr",
  "eɪ": "ɛr",
  "ɑ": "ɑr",
  "ɔ": "ɔr",
  "oʊ": "ɔr",
};

const QUOTA_WARN_SECS = 16200;
const QUOTA_OVER_SECS = 18000;

export function mapPhoneme(p) {
  if (typeof p !== "string") return null;
  const mapped = ALIASES[p] ?? p;
  return COURSE_SET.has(mapped) ? mapped : null;
}

function mergeRColoured(phonemes) {
  const out = [];
  for (let i = 0; i < phonemes.length; i++) {
    const cur = phonemes[i];
    const next = phonemes[i + 1];
    const after = phonemes[i + 2];
    const afterIsVowel = Boolean(after && after.ipa !== null && VOWELS.has(after.ipa));
    if (cur.ipa && cur.ipa in R_COLOURED && next && next.ipa === "r" && !afterIsVowel) {
      out.push({
        ipa: R_COLOURED[cur.ipa],
        score: Math.min(cur.score, next.score),
      });
      i += 1;
    } else {
      out.push(cur);
    }
  }
  return out;
}

export function parseResult(json) {
  if (!json || !Array.isArray(json.NBest) || json.NBest.length === 0 || !json.NBest[0]) {
    throw new Error("azure-empty");
  }
  const best = json.NBest[0];
  const overall = {
    accuracy: best.AccuracyScore,
    fluency: best.FluencyScore,
    prosody: best.ProsodyScore ?? null,
    total: best.PronScore,
  };
  const words = (best.Words || []).map((w) => {
    const mapped = (w.Phonemes || []).map((ph) => ({
      ipa: mapPhoneme(ph.Phoneme),
      score: ph.AccuracyScore,
    }));
    return {
      word: w.Word,
      score: w.AccuracyScore,
      error: w.ErrorType,
      phonemes: mergeRColoured(mapped),
    };
  });
  const text = best.Lexical || json.DisplayText || "";
  const display = best.Display || json.DisplayText || text;
  return { overall, words, text, display };
}

export function weakPhonemes(parsed, threshold = 70) {
  const seen = new Set();
  const weak = [];
  for (const w of parsed?.words || []) {
    for (const ph of w.phonemes || []) {
      if (ph.ipa && ph.score < threshold && !seen.has(ph.ipa)) {
        seen.add(ph.ipa);
        weak.push(ph.ipa);
      }
    }
  }
  return weak;
}

export function recordPron(state, parsed, seconds, monthKey) {
  const pron = { ...(state.pron || {}) };
  for (const w of parsed?.words || []) {
    for (const ph of w.phonemes || []) {
      if (!ph.ipa) continue;
      const prev = pron[ph.ipa] || { sum: 0, n: 0 };
      pron[ph.ipa] = { sum: prev.sum + ph.score, n: prev.n + 1 };
    }
  }
  const azureSecs = { ...(state.azureSecs || {}) };
  azureSecs[monthKey] = (azureSecs[monthKey] || 0) + seconds;
  return {
    ...state,
    pron,
    azureSecs,
  };
}

export function quotaState(state, monthKey) {
  const used = state?.azureSecs?.[monthKey] || 0;
  if (used >= QUOTA_OVER_SECS) return "over";
  if (used >= QUOTA_WARN_SECS) return "warn";
  return "ok";
}

export function canSend(seconds, peak) {
  return Number.isFinite(seconds) && Number.isFinite(peak) && seconds >= 0.5 && peak >= 0.02;
}

export function azureErrorVi(err) {
  const code = typeof err === "string" ? err : (err?.message || "");
  if (code === "azure-401" || code === "azure-403") {
    return "Khóa Azure sai hoặc hết hạn. Vào Cài đặt để nhập lại.";
  }
  if (code === "azure-429") {
    return "Đã dùng hết lượt chấm miễn phí. Thử lại sau.";
  }
  if (code === "azure-offline") {
    return "Không có mạng. Bản ghi vẫn được lưu.";
  }
  if (code === "azure-region") {
    return "Vùng Azure không đúng. Vào Cài đặt, ghi liền không dấu, ví dụ southeastasia.";
  }
  if (code === "azure-empty") {
    return "Azure không nghe ra từ. Nói to, rõ hơn rồi ghi lại.";
  }
  if (code === "azure-400") {
    return `Azure từ chối bản ghi (mã ${code}). Thử ghi lại.`;
  }
  return `Azure đang lỗi (mã ${code || "không rõ"}). Thử lại sau.`;
}

export async function scoreTake({
  state,
  blob,
  referenceText,
  assessFn = assess,
  toWavFn = toWav16k,
  now = Date.now(),
}) {
  const key = state?.settings?.azureKey;
  if (!key) {
    return {
      state,
      parsed: null,
      messageVi: "Chưa có khóa Azure: tự nghe lại và so với mẫu.",
    };
  }

  const monthKey = localDate(now).slice(0, 7);
  if (quotaState(state, monthKey) === "over") {
    return {
      state,
      parsed: null,
      messageVi: "Đã dùng hết 5 giờ chấm miễn phí của tháng này.",
    };
  }

  let wav, seconds, peak;
  try {
    ({ wav, seconds, peak } = await toWavFn(blob));
  } catch {
    return { state, parsed: null, messageVi: "Không đọc được bản ghi. Thử ghi lại." };
  }
  if (!canSend(seconds, peak)) {
    return {
      state,
      parsed: null,
      messageVi: "Bản ghi quá ngắn hoặc quá nhỏ. Thử ghi lại.",
    };
  }

  let parsed;
  try {
    const raw = await assessFn({
      key,
      region: state.settings.azureRegion,
      wav,
      referenceText,
    });
    parsed = parseResult(raw);
  } catch (err) {
    return {
      state,
      parsed: null,
      messageVi: azureErrorVi(err),
    };
  }

  const nextState = recordPron(state, parsed, seconds, monthKey);
  return {
    state: nextState,
    parsed,
    messageVi: null,
    seconds,
  };
}
