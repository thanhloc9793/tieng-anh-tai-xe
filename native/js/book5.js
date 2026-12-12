// Stage 5 helpers: day to unit and chapter, writing and speaking targets, the writing check, book loading.
// The targets and writingReport mirror pipeline/native_s5.py.

export const S5_DAYS = 400;
export const S5_UNITS = 80;
const CYCLE_FROM = 41;

// Day 1-400 walks units 1-80; after that the adult half (units 41-80) repeats so the stage never runs out.
export function dayInfo(day) {
  const d = Math.max(1, Math.floor(day) || 1);
  const chapter = ((d - 1) % 5) + 1;
  if (d <= S5_DAYS) return { unit: Math.ceil(d / 5), chapter, cycle: 0 };
  const k = Math.ceil((d - S5_DAYS) / 5) - 1;
  const span = S5_UNITS - CYCLE_FROM + 1;
  return { unit: CYCLE_FROM + (k % span), chapter, cycle: Math.floor(k / span) + 1 };
}

const lerp = (unit, a, b) => Math.round(a + ((Math.min(S5_UNITS, Math.max(1, unit)) - 1) * (b - a)) / (S5_UNITS - 1));
export const journalMinWords = (unit) => lerp(unit, 40, 120);
export const summaryMinWords = (unit) => lerp(unit, 60, 150);
export const wpmTarget = (unit) => lerp(unit, 80, 110);

export const CONNECTORS = ["because", "but", "so", "then", "after", "when", "although", "however", "first", "finally",
  "before", "while", "since", "also", "until", "if"];

const WORD_RE = /[A-Za-z']+/g;
export function wordsOf(text) {
  // Curly apostrophes (phone keyboards) count as straight ones; 1990s and 21st are numbers, not words.
  const t = String(text).replace(/[\u2018\u2019]/g, "'").replace(/\b\d+(?:s|st|nd|rd|th)\b/g, " ");
  return (t.match(WORD_RE) || []).map((w) => w.replace(/^'+|'+$/g, "")).filter(Boolean);
}

export function sentencesOf(text) {
  return String(text).split(/(?<=[.!?])["”’']?\s+/).map((s) => s.trim()).filter(Boolean);
}

const IRREGULAR = Object.fromEntries((
  "be:am,is,are,was,were,been,being have:has,had do:does,did,done go:goes,went,gone say:said get:got,gotten make:made " +
  "know:knew,known think:thought take:took,taken see:saw,seen come:came give:gave,given find:found tell:told feel:felt " +
  "bring:brought begin:began,begun keep:kept hold:held write:wrote,written stand:stood hear:heard mean:meant meet:met run:ran " +
  "pay:paid sit:sat speak:spoke,spoken leave:left lose:lost fall:fell,fallen send:sent build:built understand:understood " +
  "break:broke,broken spend:spent drive:drove,driven buy:bought wear:wore,worn choose:chose,chosen throw:threw,thrown " +
  "catch:caught win:won forget:forgot,forgotten sell:sold teach:taught eat:ate,eaten fly:flew,flown sleep:slept " +
  "good:better,best bad:worse,worst child:children man:men woman:women person:people foot:feet tooth:teeth"
).split(" ").flatMap((item) => { const [base, forms] = item.split(":"); return forms.split(",").map((f) => [f, base]); }));

// Dictionary forms an inflected word may come from: walked -> walk, tried -> try, hoping -> hope.
export function baseForms(word) {
  const w = word.toLowerCase();
  const out = [w];
  if (IRREGULAR[w]) out.push(IRREGULAR[w]);
  if (w.includes("'")) {
    if (w.endsWith("n't")) out.push(w.slice(0, -3), w === "won't" ? "will" : w === "can't" ? "can" : "");
    else out.push(w.split("'")[0]);
    return out.filter(Boolean);
  }
  for (const suf of ["ing", "ed", "es", "s", "er", "est", "ly", "ness", "ful", "less", "ment", "y"]) {
    if (w.endsWith(suf) && w.length > suf.length + 1) {
      const b = w.slice(0, -suf.length);
      out.push(b, b + "e");
      if (b.length >= 3 && b.at(-1) === b.at(-2)) out.push(b.slice(0, -1));
      if (b.endsWith("i")) out.push(b.slice(0, -1) + "y");
    }
  }
  return out;
}

// What the app can say for sure about a paragraph: length, words not in the spelling list, sentences, linking words, capitals.
export function writingReport(text, words, minWords) {
  const toks = wordsOf(text);
  const odd = toks.filter((w) => !/^\d+$/.test(w) && !baseForms(w).some((b) => words.has(b)));
  const sents = sentencesOf(text);
  const low = toks.map((w) => w.toLowerCase());
  return {
    words: toks.length,
    enough: toks.length >= minWords,
    odd,
    oddRate: toks.length ? odd.length / toks.length : 0,
    sentences: sents.length,
    connectors: CONNECTORS.filter((c) => low.includes(c)),
    capitals: sents.every((s) => !/^[a-z]/.test(s)) && !toks.includes("i"),
  };
}

export function writingPassed(r, { minConnectors = 1, maxOdd = 0.05 } = {}) {
  return r.enough && r.oddRate <= maxOdd && r.connectors.length >= minConnectors;
}

// Closest spelling-list words at edit distance 1 (a missing, extra, wrong or swapped letter).
export function suggestions(word, words, limit = 3) {
  const w = word.toLowerCase();
  const abc = "abcdefghijklmnopqrstuvwxyz";
  const found = new Set();
  const add = (c) => { if (c !== w && words.has(c)) found.add(c); };
  for (let i = 0; i <= w.length; i++) {
    for (const ch of abc) add(w.slice(0, i) + ch + w.slice(i));
    if (i < w.length) {
      add(w.slice(0, i) + w.slice(i + 1));
      for (const ch of abc) add(w.slice(0, i) + ch + w.slice(i + 1));
      if (i + 1 < w.length) add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
    }
  }
  return [...found].slice(0, limit);
}

const books = new Map();
export async function loadBook(unit, fetchJson) {
  if (!books.has(unit)) books.set(unit, fetchJson(`data/s5/books/u${String(unit).padStart(2, "0")}.json`));
  return books.get(unit);
}

let spellList = null;
export async function loadWords(fetchText) {
  if (!spellList) spellList = fetchText("data/s5/words.txt").then((t) => new Set(t.split(/\r?\n/).filter(Boolean)));
  return spellList;
}

// The browser's own English voice: stage 5 has no recorded audio for its books.
export function speak(text, rate = 0.95) {
  if (!("speechSynthesis" in window)) return false;
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang === "en-US") || voices.find((v) => v.lang?.startsWith("en"));
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  if (voice) u.voice = voice;
  u.rate = rate;
  speechSynthesis.speak(u);
  return true;
}

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}
