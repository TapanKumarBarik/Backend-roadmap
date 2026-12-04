import { readJson, writeJson } from '../storage.js';
import { REVIEW_RULES, STORAGE } from '../../config/index.js';
import { dayName } from './days.js';
import { enqueueCards } from './review.js';

let cardsCachePromise = null;

/** Fetch and cache /lesson-cards.json once per session. */
export function fetchLessonCards() {
  if (!cardsCachePromise) {
    cardsCachePromise = fetch('/lesson-cards.json')
      .then((res) => (res.ok ? res.json() : { modules: {} }))
      .catch(() => ({ modules: {} }));
  }
  return cardsCachePromise;
}

export function readReviewPrefs() {
  const stored = readJson(STORAGE.reviewPrefs, null);
  return { autoQueue: stored && typeof stored.autoQueue === 'boolean' ? stored.autoQueue : true };
}

export function writeReviewPrefs(prefs) {
  return writeJson(STORAGE.reviewPrefs, { autoQueue: Boolean(prefs.autoQueue) });
}

/**
 * When a reader finishes a lesson, add its extracted quiz & glossary flash cards
 * to their spaced-review queue, respecting the auto-queue setting and daily new-card cap.
 */
export async function queueLessonCardsOnDone(modulePath) {
  if (!modulePath || !readReviewPrefs().autoQueue) return 0;
  const data = await fetchLessonCards();
  const cards = (data && data.modules && data.modules[modulePath]) || [];
  if (!cards.length) return 0;

  const today = dayName();
  const state = readJson(STORAGE.review, {});
  const addedRecord = readJson(STORAGE.reviewAdded, { day: today, count: 0 });
  const addedToday = addedRecord && addedRecord.day === today ? Number(addedRecord.count) || 0 : 0;

  const { state: nextState, added } = enqueueCards(
    state,
    modulePath,
    cards.map((c) => c.id),
    today,
    {
      intervals: REVIEW_RULES.intervalsDays,
      dailyCap: REVIEW_RULES.dailyNewCardsCap || 10,
      addedToday
    }
  );

  if (added > 0) {
    writeJson(STORAGE.review, nextState);
    writeJson(STORAGE.reviewAdded, { day: today, count: addedToday + added });
  }
  return added;
}
