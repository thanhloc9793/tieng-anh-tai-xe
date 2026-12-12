// The day's review queue across stages: stage 1 sound cards, stage 2 word cards, stage 3 sentence cards.
import { cardQueue, s1Day } from "./cards.js";
import { wordCardQueue } from "./words.js";
import { storyCardQueue, contentDay } from "./phonics.js";
import { localDate } from "./plan.js";

const S2_DAYS = 150;
const S3_DAYS = 250;
const S4_DAYS = 350;

export function reviewQueue(state, data, now = Date.now()) {
  const ids = cardQueue(state, data.sounds, data.sequence, s1Day(state, data.sequence), now);
  if (state.stage >= 2 && data.s2) {
    // After stage 2 every stage 2 item stays in review, whatever the new stage's day is.
    ids.push(...wordCardQueue(state, data.s2.words, state.stage === 2 ? state.lessonDay : S2_DAYS, now));
  }
  const today = contentDay(state, localDate(now));
  if (state.stage >= 3 && data.s3) ids.push(...storyCardQueue(state, data.s3.stories, state.stage === 3 ? today : S3_DAYS + 1, now));
  if (state.stage >= 4 && data.s4) ids.push(...storyCardQueue(state, data.s4.stories, state.stage === 4 ? today : S4_DAYS + 1, now));
  return ids;
}
