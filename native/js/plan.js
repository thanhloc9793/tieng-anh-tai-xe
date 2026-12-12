// Day plan scheduling, lesson day progression, and total study hours calculation.

export function localDate(ms = Date.now()) {
  const d = new Date(ms);
  const y = String(d.getFullYear());
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function unitForDay(sequence, day) {
  if (!sequence || !Number.isFinite(day) || day < 1 || day > sequence.total_days) {
    return null;
  }
  let cursor = 0;
  for (const unit of sequence.units) {
    if (day <= cursor + unit.days) {
      return { unit, dayInUnit: day - cursor };
    }
    cursor += unit.days;
  }
  return null;
}

export function dayPlan(stageEntry, secsToday = {}) {
  const dm = stageEntry?.daily_minutes || {};
  const listen = dm.listen || 0;
  const sounds = dm.sounds || 0;
  const review = dm.review || 0;
  const speak = dm.speak || 0;
  const read = dm.read || 0;
  const write = dm.write || 0;

  const morningListen = Math.ceil(listen / 2);
  const morningSounds = Math.floor(sounds / 2);
  const afternoonListen = listen - morningListen;
  const afternoonSounds = sounds - morningSounds;

  const rawRows = [
    { session: "morning", activity: "listen", targetMin: morningListen },
    { session: "morning", activity: "sounds", targetMin: morningSounds },
    { session: "morning", activity: "read", targetMin: read },
    { session: "afternoon", activity: "listen", targetMin: afternoonListen },
    { session: "afternoon", activity: "sounds", targetMin: afternoonSounds },
    { session: "afternoon", activity: "write", targetMin: write },
    { session: "afternoon", activity: "review", targetMin: review },
    { session: "afternoon", activity: "speak", targetMin: speak },
  ].filter((row) => row.targetMin > 0);

  const remaining = {};
  for (const row of rawRows) {
    if (!(row.activity in remaining)) {
      const secs = secsToday?.[row.activity] || 0;
      remaining[row.activity] = Math.max(0, Math.floor(secs / 60));
    }
  }

  return rawRows.map((row, idx) => {
    const hasLaterSame = rawRows.slice(idx + 1).some((r) => r.activity === row.activity);
    const avail = remaining[row.activity];
    const doneMin = hasLaterSame ? Math.min(avail, row.targetMin) : avail;
    remaining[row.activity] = avail - doneMin;
    return {
      session: row.session,
      activity: row.activity,
      targetMin: row.targetMin,
      doneMin,
    };
  });
}

export function completeSoundLesson(state, todayKey) {
  if (state.soundsDoneOn === todayKey) {
    return { ...state };
  }
  return {
    ...state,
    lessonDay: state.lessonDay + 1,
    soundsDoneOn: todayKey,
  };
}

export function totalHours(state) {
  let total = 0;
  const days = state?.secs || {};
  for (const day of Object.values(days)) {
    if (!day || typeof day !== "object") continue;
    for (const secs of Object.values(day)) {
      if (typeof secs === "number" && Number.isFinite(secs)) {
        total += secs;
      }
    }
  }
  return total / 3600;
}

export function testOpen(state, stages) {
  const stageEntry = stages?.[state.stage - 1];
  if (!stageEntry) return false;
  return totalHours(state) >= stageEntry.hours[1];
}
