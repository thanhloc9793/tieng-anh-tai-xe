// Review card queue and daily sound/prosody lesson content selection.
import { newCard, dueCards } from "../../js/srs.js";
import { unitForDay } from "./plan.js";

const PROSODY_KINDS = ["stress", "schwa", "linking", "intonation"];

export function soundsUpTo(sequence, day) {
  if (!sequence || !Array.isArray(sequence.units) || !Number.isFinite(day) || day < 1) {
    return [];
  }
  const info = unitForDay(sequence, day);
  const stopAt = info ? info.unit.n : day > sequence.total_days ? Infinity : -1;
  if (stopAt < 0) return [];

  const seen = new Set();
  const ipas = [];
  for (const unit of sequence.units) {
    for (const ipa of unit.new || []) {
      if (!seen.has(ipa)) {
        seen.add(ipa);
        ipas.push(ipa);
      }
    }
    if (unit.n === stopAt) break;
  }
  return ipas;
}

function collectPairs(soundList) {
  const pairs = [];
  for (const sound of soundList) {
    for (const p of sound.pairs || []) {
      pairs.push({
        target: p.target,
        other: p.other,
        type: p.type,
        ...(p.contrast !== undefined ? { contrast: p.contrast } : {}),
        ipa: sound.ipa,
      });
    }
  }
  return pairs;
}

function weakestIpas(sounds, sequence, state, count = 4) {
  const courseOrder = soundsUpTo(sequence, sequence?.total_days || 0);
  const ipas = courseOrder.length > 0 ? courseOrder : sounds.map((s) => s.ipa);
  const ear = state?.ear || {};
  const pron = state?.pron || {};

  const ranked = ipas.map((ipa, idx) => {
    const e = ear[ipa];
    const right = e?.right || 0;
    const wrong = e?.wrong || 0;
    const total = right + wrong;
    const wrongRate = total > 0 ? wrong / total : 0;

    const p = pron[ipa];
    const pronAvg = p && p.n > 0 ? p.sum / p.n : 100;

    return { ipa, wrongRate, pronAvg, idx };
  });

  ranked.sort((a, b) => {
    if (b.wrongRate !== a.wrongRate) return b.wrongRate - a.wrongRate;
    if (a.pronAvg !== b.pronAvg) return a.pronAvg - b.pronAvg;
    return a.idx - b.idx;
  });

  return ranked.slice(0, count).map((r) => r.ipa);
}

export function lessonContent(sounds, sequence, prosody, day, state = null) {
  const byIpa = new Map((sounds || []).map((s) => [s.ipa, s]));
  const info = unitForDay(sequence, day);

  if (info) {
    const { unit } = info;
    const newSounds = (unit.new || []).map((ipa) => byIpa.get(ipa)).filter(Boolean);
    const reviewSounds = (unit.review || []).map((ipa) => byIpa.get(ipa)).filter(Boolean);
    const pairs = collectPairs([...newSounds, ...reviewSounds]);
    const prosodyItems =
      unit.prosody && Array.isArray(prosody?.[unit.prosody])
        ? prosody[unit.prosody].map((item) => ({ ...item, kind: unit.prosody }))
        : [];

    return { unit, newSounds, reviewSounds, pairs, prosodyItems };
  }

  if (sequence && Number.isFinite(day) && day > sequence.total_days) {
    const reviewSounds = weakestIpas(sounds || [], sequence, state, 4)
      .map((ipa) => byIpa.get(ipa))
      .filter(Boolean);
    const pairs = collectPairs(reviewSounds);
    const prosodyItems = [];
    for (const kind of PROSODY_KINDS) {
      const items = prosody?.[kind];
      if (!Array.isArray(items)) continue;
      for (const item of items.slice(0, 2)) {
        prosodyItems.push({ ...item, kind });
      }
    }
    return { unit: null, newSounds: [], reviewSounds, pairs, prosodyItems };
  }

  return { unit: null, newSounds: [], reviewSounds: [], pairs: [], prosodyItems: [] };
}

export function cardQueue(state, sounds, sequence, day, now, newPerDay = 10) {
  const unlockedIpas = soundsUpTo(sequence, day);
  const byIpa = new Map((sounds || []).map((s) => [s.ipa, s]));
  const cardsMap = state?.cards || {};

  const seenIds = new Set();
  const existing = [];
  const unseen = [];

  for (const ipa of unlockedIpas) {
    const sound = byIpa.get(ipa);
    if (!sound) continue;
    for (const ex of sound.examples || []) {
      const id = String(ex.word).toLowerCase();
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const stored = cardsMap[id];
      if (stored) {
        existing.push(stored.id ? stored : { ...newCard(id), ...stored });
      } else {
        unseen.push(id);
      }
    }
  }

  const dueIds = dueCards(existing, now).map((c) => c.id);
  const freshIds = unseen.slice(0, Math.max(0, newPerDay));
  return [...dueIds, ...freshIds];
}

export function speakItems(content) {
  if (!content) return [];
  const unique = new Set();

  if (Array.isArray(content.newSounds) && content.newSounds.length > 0) {
    for (const sound of content.newSounds) {
      for (const ex of sound.examples || []) {
        if (ex?.word) unique.add(ex.word);
      }
      for (const p of sound.pairs || []) {
        if (p?.target) unique.add(p.target);
        if (p?.other) unique.add(p.other);
      }
    }
    return [...unique];
  }

  if (Array.isArray(content.prosodyItems) && content.prosodyItems.length > 0) {
    for (const item of content.prosodyItems) {
      if (item?.text) unique.add(item.text);
    }
    return [...unique];
  }

  for (const sound of content.reviewSounds || []) {
    for (const ex of sound.examples || []) {
      if (ex?.word) unique.add(ex.word);
    }
    for (const p of sound.pairs || []) {
      if (p?.target) unique.add(p.target);
      if (p?.other) unique.add(p.other);
    }
  }
  return [...unique];
}

// Stage 1 lesson day for card unlocking: past stage 1 every stage 1 sound is unlocked.
export function s1Day(state, sequence) {
  return state?.stage >= 2 ? sequence?.total_days ?? state.lessonDay : state?.lessonDay;
}
