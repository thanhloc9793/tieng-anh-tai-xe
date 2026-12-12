// Stage 2 words and chunks: day slices, picture choices and the review card queue.
import { newCard, dueCards } from "../../js/srs.js";

export const DAYS_PER_UNIT = 5;

function unitList(words) {
  return Array.isArray(words?.units) ? words.units : [];
}

// Items of unit ceil(day/5) whose index i falls in slot floor(i*5/n) === (day-1) % 5.
export function wordsForDay(words, day) {
  if (!Number.isFinite(day) || day < 1) return [];
  const unitN = Math.ceil(day / DAYS_PER_UNIT);
  const unit = unitList(words).find((u) => u.n === unitN);
  if (!unit) return [];
  const items = unit.items || [];
  const slot = (day - 1) % DAYS_PER_UNIT;
  return items.filter((_, i) => Math.floor((i * DAYS_PER_UNIT) / items.length) === slot);
}

export function itemsUpTo(words, day) {
  const out = [];
  for (let d = 1; d <= day; d++) {
    const part = wordsForDay(words, d);
    if (part.length === 0 && d > 1 && Math.ceil(d / DAYS_PER_UNIT) > unitList(words).length) break;
    out.push(...part);
  }
  return out;
}

export function pickChoices(target, pool, n = 4, rand = Math.random) {
  const used = new Set([target.emoji]);
  const others = [];
  const shuffled = [...(pool || [])].sort(() => rand() - 0.5);
  for (const item of shuffled) {
    if (others.length >= n - 1) break;
    if (!item || item.id === target.id || used.has(item.emoji)) continue;
    used.add(item.emoji);
    others.push(item);
  }
  const all = [target, ...others];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

export function wordCardQueue(state, words, day, now, newPerDay = 7) {
  const cardsMap = state?.cards || {};
  const existing = [];
  const unseen = [];
  for (const item of itemsUpTo(words, day)) {
    const id = `w:${item.id}`;
    const stored = cardsMap[id];
    if (stored) existing.push(stored.id ? stored : { ...newCard(id), ...stored });
    else unseen.push(id);
  }
  const due = dueCards(existing, now).map((c) => c.id);
  return [...due, ...unseen.slice(0, Math.max(0, newPerDay))];
}

export function findItem(words, id) {
  const key = String(id).replace(/^w:/, "");
  for (const u of unitList(words)) {
    for (const it of u.items || []) if (it.id === key) return it;
  }
  return null;
}
