import { all, run } from './d1.js';

/** Current UTC calendar date as YYYY-MM-DD. */
export function utcDayStr(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/** Increment the reader's activity count for a calendar day (default: today UTC). */
export async function recordActivityDay(env, userId, day = utcDayStr()) {
  if (!userId || !day) return;
  await run(
    env,
    `INSERT INTO activity_days (user_id, day, count) VALUES (?1, ?2, 1)
     ON CONFLICT(user_id, day) DO UPDATE SET count = activity_days.count + 1`,
    userId,
    day
  );
}

/**
 * Compute current and longest consecutive-day streaks from a map of { YYYY-MM-DD: count }.
 * A streak whose last active day was yesterday is still alive today.
 */
export function computeStreaksFromDays(daysMap, today = utcDayStr()) {
  const active = new Set(Object.entries(daysMap).filter(([, c]) => c > 0).map(([d]) => d));
  if (active.size === 0) return { currentStreak: 0, longestStreak: 0 };

  let cursor = active.has(today) ? today : addUtcDays(today, -1);
  let currentStreak = 0;
  while (active.has(cursor)) {
    currentStreak += 1;
    cursor = addUtcDays(cursor, -1);
  }

  const sorted = [...active].sort();
  let longestStreak = 0;
  let runLen = 0;
  let prev = null;
  for (const key of sorted) {
    runLen = prev !== null && addUtcDays(prev, 1) === key ? runLen + 1 : 1;
    if (runLen > longestStreak) longestStreak = runLen;
    prev = key;
  }

  return { currentStreak, longestStreak };
}

/** Load the last ~1 year (371 days) of activity counts for a user. */
export async function fetchActivityDays(env, userId, today = utcDayStr()) {
  const since = addUtcDays(today, -371);
  const rows = await all(
    env,
    'SELECT day, count FROM activity_days WHERE user_id = ?1 AND day >= ?2 ORDER BY day',
    userId,
    since
  );
  const days = {};
  for (const r of rows) {
    if (r.day && r.count > 0) days[r.day] = r.count;
  }
  return days;
}
