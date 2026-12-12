// SM-2-lite card scheduling. Pure functions; times are epoch ms.
const DAY = 86400000;
const MIN_EASE = 1.3;
const round2 = (x) => Math.round(x * 100) / 100;

export function newCard(id) {
  return { id, due: 0, interval: 0, ease: 2.5, reps: 0, lastReviewed: 0 };
}

export function grade(card, rating, now) {
  const c = { ...card, lastReviewed: now };
  if (rating === "again") {
    c.reps = 0;
    c.interval = 0;
    c.ease = Math.max(MIN_EASE, round2(c.ease - 0.2));
    c.due = now + 10 * 60000;
    return c;
  }
  if (rating === "hard") {
    c.interval = Math.max(1, Math.round(c.interval * 1.2));
    c.ease = Math.max(MIN_EASE, round2(c.ease - 0.15));
  } else if (rating === "good") {
    c.interval = c.reps === 0 ? 1 : c.reps === 1 ? 3 : Math.round(c.interval * c.ease);
  } else {
    throw new Error(`unknown rating ${rating}`);
  }
  c.reps += 1;
  c.due = now + c.interval * DAY;
  return c;
}

export function dueCards(cards, now) {
  return cards.filter((c) => c.due <= now).sort((a, b) => a.due - b.due);
}
