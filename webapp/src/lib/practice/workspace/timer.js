// The optional timer beside the editor: a stopwatch, or a countdown of 15, 30 or 45 minutes, and the best time a reader has taken on each problem, kept on the
// device. Pure: the clock is passed in, so the rules are tested without waiting.

export const COUNTDOWNS = [15, 30, 45]; // minutes

/** "12:05" for 725000 ms; "1:02:03" past an hour. A negative or missing value is 0:00. */
export function clock(ms) {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/**
 * The state of a timer: `mode` 'off' | 'stopwatch' | 'countdown', `limitMs` for a countdown, `elapsedMs` counted so far, `startedAt` when it last started running
 * (null while paused). Everything is a plain value, so a screen can keep it in state.
 */
export const IDLE = Object.freeze({ mode: 'off', limitMs: 0, elapsedMs: 0, startedAt: null });

/** The timer set up for `mode` (and `minutes` for a countdown), not running yet. */
export const setUp = (mode, minutes = 0) => (mode === 'off' ? IDLE : { mode, limitMs: mode === 'countdown' ? minutes * 60000 : 0, elapsedMs: 0, startedAt: null });

export const isRunning = (t) => t.startedAt !== null;
export const start = (t, now) => (t.mode === 'off' || isRunning(t) ? t : { ...t, startedAt: now });
export const pause = (t, now) => (isRunning(t) ? { ...t, elapsedMs: t.elapsedMs + (now - t.startedAt), startedAt: null } : t);
export const reset = (t) => (t.mode === 'off' ? t : setUp(t.mode, t.limitMs / 60000));

/** How long the timer has run at `now`. */
export const elapsed = (t, now) => t.elapsedMs + (isRunning(t) ? Math.max(0, now - t.startedAt) : 0);

/** What a timer shows at `now`: the time left for a countdown (0 when it is up), else the time run. */
export const shown = (t, now) => (t.mode === 'countdown' ? Math.max(0, t.limitMs - elapsed(t, now)) : elapsed(t, now));

/** True when a countdown has run out. */
export const isUp = (t, now) => t.mode === 'countdown' && elapsed(t, now) >= t.limitMs;

/** True when the timer was used on this problem (it ran, so a time is worth keeping). */
export const wasUsed = (t, now) => t.mode !== 'off' && elapsed(t, now) > 0;

/**
 * The best times after a solve: `times` is { slug: ms }, and the new one replaces the old only when it is faster. Returns `{ times, best, improved }`, where `best` is
 * the time to show as the best and `improved` says this one is the new best (the first time counts).
 */
export function recordBest(times, slug, ms) {
  const old = times && typeof times === 'object' ? times : {};
  const had = typeof old[slug] === 'number' && old[slug] > 0 ? old[slug] : null;
  const rounded = Math.max(1000, Math.round(ms / 1000) * 1000);
  if (had !== null && had <= rounded) return { times: old, best: had, improved: false };
  return { times: { ...old, [slug]: rounded }, best: rounded, improved: true };
}
