// Lesson 16 of the OpenAI track: Section 4's token bucket (class `Bucket`) written out in JavaScript.
// The bucket is refilled continuously at `rate` per second, never above `capacity`; a request costs 1 and is refused when the level is below that.

/** "60 requests per minute" is one request per second on average. */
export const RPM = 60;
export const RATE = RPM / 60;

/** A bucket that holds a whole minute of requests (60) and one that holds one second of them (1), as in the lesson's first table. */
export const CAPACITIES = [60, 1];

/** Replays `times` (seconds) through a bucket that starts full: for each request the level after the refill, whether it was accepted, and the level afterwards. */
export function replay(rate, capacity, times) {
  let level = capacity;
  let last = 0;
  return times.map((t) => {
    level = Math.min(capacity, level + (t - last) * rate);
    last = t;
    const before = level;
    const accepted = level >= 1;
    if (accepted) level -= 1;
    return { t, before, accepted, level };
  });
}

export const accepted = (rows) => rows.filter((r) => r.accepted).length;

/** The three request patterns of the lesson: a burst of 10 in half a second, 10 requests one second apart, and the refill table (a bucket of 5 at 1 per second). */
export const SCENARIOS = [
  { id: 'burst', times: Array.from({ length: 10 }, (_, i) => i * 0.05), capacities: CAPACITIES, rate: RATE },
  { id: 'steady', times: Array.from({ length: 10 }, (_, i) => i), capacities: CAPACITIES, rate: RATE },
  { id: 'refill', times: [0, 0, 0, 0, 0, 0, 0.5, 1.0, 1.5, 2.0, 2.5], capacities: [5], rate: 1 }
];

export const scenario = (id) => SCENARIOS.find((s) => s.id === id);

/** The replay of one scenario at one capacity. */
export const run = (id, capacity) => { const s = scenario(id); return replay(s.rate, capacity, s.times); };
