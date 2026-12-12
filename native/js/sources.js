// Listening band selection, source picker, and listening session recording.

import { localDate } from "./plan.js";

export function currentBand(bands, totalHours) {
  if (!Array.isArray(bands) || bands.length === 0) {
    return null;
  }
  const hours = Number.isFinite(totalHours) ? totalHours : 0;
  for (const band of bands) {
    if (hours >= band.from && hours < band.to) {
      return band;
    }
  }
  return bands[bands.length - 1];
}

export function pickSource(listening, embed, state, totalHours) {
  const band = currentBand(listening?.bands, totalHours);
  if (!band || !band.mix) {
    return null;
  }

  const eligible = (listening?.sources || []).filter(
    (s) => !s.reserved_for_test && (!embed || Boolean(embed[s.id]))
  );
  if (eligible.length === 0) {
    return null;
  }

  const kindSecs = state?.kindSecs || {};
  const sourceSecs = state?.sourceSecs || {};
  const bandKinds = Object.keys(band.mix);

  let bandTotalSecs = 0;
  for (const kind of bandKinds) {
    bandTotalSecs += kindSecs[kind] || 0;
  }

  let bestKind = null;
  let bestDeficit = -Infinity;
  let bestSource = null;

  for (const kind of bandKinds) {
    const unfinished = eligible.find(
      (s) => s.kind === kind && (sourceSecs[s.id] || 0) < s.est_hours * 3600
    );
    if (!unfinished) {
      continue;
    }
    const share = bandTotalSecs > 0 ? (kindSecs[kind] || 0) / bandTotalSecs : 0;
    const deficit = band.mix[kind] - share;
    if (deficit > bestDeficit) {
      bestDeficit = deficit;
      bestKind = kind;
      bestSource = unfinished;
    }
  }

  if (bestKind !== null && bestSource) {
    return bestSource;
  }

  const bandSet = new Set(bandKinds);
  const pool = eligible.filter((s) => bandSet.has(s.kind));
  const fallbackPool = pool.length > 0 ? pool : eligible;

  let lowestSource = null;
  let lowestRatio = Infinity;
  for (const s of fallbackPool) {
    const ratio = (sourceSecs[s.id] || 0) / s.est_hours;
    if (ratio < lowestRatio) {
      lowestRatio = ratio;
      lowestSource = s;
    }
  }

  return lowestSource;
}

export function addListen(state, sourceId, kind, secs, understood, now = Date.now()) {
  const add = Number.isFinite(secs) && secs > 0 ? secs : 0;
  const today = localDate(now);
  const prevSecs = state.secs || {};
  const prevDay = prevSecs[today] || {};
  const prevSourceSecs = state.sourceSecs || {};
  const prevKindSecs = state.kindSecs || {};
  const addUnderstood = understood === "yes" || understood === "partly" ? add : 0;

  return {
    ...state,
    secs: {
      ...prevSecs,
      [today]: {
        ...prevDay,
        listen: (prevDay.listen || 0) + add,
      },
    },
    understoodSecs: (state.understoodSecs || 0) + addUnderstood,
    sourceSecs: {
      ...prevSourceSecs,
      [sourceId]: (prevSourceSecs[sourceId] || 0) + add,
    },
    kindSecs: {
      ...prevKindSecs,
      [kind]: (prevKindSecs[kind] || 0) + add,
    },
  };
}
