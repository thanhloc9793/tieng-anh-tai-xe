// Stage 3 logic: graphemes taught so far, splitting words into letter buttons, dictation, spelling checks and retell scoring.
import { normalize } from "./qa.js";
import { newCard, dueCards } from "../../js/srs.js";

export const S3_DAYS = 250;

export function unitOfDay(day) {
  return Math.max(1, Math.ceil(day / 5));
}

// The lesson day whose story is read today: finishing the letters lesson moves lessonDay on at once.
export function contentDay(state, todayKey) {
  const d = state?.lessonDay || 1;
  return state?.soundsDoneOn === todayKey && d > 1 ? d - 1 : d;
}

export function graphemesUpTo(gpc, unit) {
  const out = [];
  for (const u of gpc?.units || []) {
    if (u.n > unit) continue;
    for (const g of u.new || []) out.push(g.grapheme);
  }
  return out;
}

// Split a word into taught graphemes, longest first with backtracking; null when it cannot be done.
export function segment(word, graphemes) {
  const w = String(word).toLowerCase();
  const gs = [...new Set(graphemes)].sort((a, b) => b.length - a.length);
  const memo = new Map();
  const go = (i) => {
    if (i === w.length) return [];
    if (memo.has(i)) return memo.get(i);
    let res = null;
    for (const g of gs) {
      if (w.startsWith(g, i)) {
        const rest = go(i + g.length);
        if (rest) {
          res = [g, ...rest];
          break;
        }
      }
    }
    memo.set(i, res);
    return res;
  };
  return go(0);
}

export function storyForDay(stories, day) {
  return (stories?.items || []).find((s) => s.unit === unitOfDay(day) && s.day === ((day - 1) % 5) + 1) || null;
}

export function storyWords(story) {
  const words = [];
  for (const p of story?.pages || []) {
    for (const m of String(p.text).matchAll(/[A-Za-z']+/g)) words.push(m[0]);
  }
  return words;
}

export function dayIndex(unit, day) {
  return (unit - 1) * 5 + day;
}

export function storiesUpTo(stories, day) {
  return (stories?.items || []).filter((s) => dayIndex(s.unit, s.day) <= day);
}

// Sentence cards ("s:<story>:<n>") from stories already read, due first, then up to newPerDay new ones.
export function storyCardQueue(state, stories, day, now, newPerDay = 3) {
  const cardsMap = state?.cards || {};
  const existing = [];
  const unseen = [];
  for (const s of storiesUpTo(stories, day - 1)) {
    (s.cards || []).forEach((_, n) => {
      const id = `s:${s.id}:${n}`;
      const stored = cardsMap[id];
      if (stored) existing.push(stored.id ? stored : { ...newCard(id), ...stored });
      else unseen.push(id);
    });
  }
  const due = dueCards(existing, now).map((c) => c.id);
  return [...due, ...unseen.slice(0, Math.max(0, newPerDay))];
}

export function findStoryCard(stories, id) {
  const m = String(id).match(/^s:(.+):(\d+)$/);
  if (!m) return null;
  const story = (stories?.items || []).find((s) => s.id === m[1]);
  const card = story?.cards?.[Number(m[2])];
  return card ? { story, card, n: Number(m[2]) } : null;
}

export function spellingKey(text) {
  return String(text || "").toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' ]+/g, " ")
    .replace(/(^|\s)'+|'+(?=\s|$)/g, "$1").replace(/\s+/g, " ").trim();
}

export function checkSpelling(typed, target) {
  return spellingKey(typed) === spellingKey(target);
}

// Share of key ideas present in a retelling: a key counts when all its content words were said.
const STOP = new Set(["a", "an", "the", "to", "of", "and", "is", "it", "in", "on", "at", "was", "he", "she", "they"]);
export function retellScore(said, keys) {
  const heard = new Set(normalize(said).split(" "));
  const list = keys || [];
  if (list.length === 0) return 0;
  const hit = list.filter((k) => {
    const words = normalize(k).split(" ").filter((w) => w && !STOP.has(w));
    return words.length > 0 && words.every((w) => heard.has(w));
  });
  return hit.length / list.length;
}

export function sentenceCount(text) {
  const marks = (String(text).match(/[.!?]/g) || []).length;
  const words = normalize(text).split(" ").filter(Boolean).length;
  return Math.max(marks, Math.floor(words / 5));
}
