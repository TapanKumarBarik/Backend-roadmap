// Lesson 02 of the Agent Orchestration and Multi-Agent Systems track: Program 1's fan-out of 16 workers, each a sleep of a fixed length, run with at most `limit` in flight, once waiting for all and once stopping
// at a quorum. The latencies are the program's own (random.seed(4), uniform(0.8, 1.2) x 50 ms, worker 5 replaced by 400 ms) drawn with CPython's generator written out in genaiPyRandom.js. The wall time here is
// the schedule computed from those latencies, with no timer slack; the lesson's measured times (a Windows timer of about 15 ms) are kept as a recorded run beside it. Pure functions, no DOM.
import { pyRandom } from './genaiPyRandom.js';

export const WORKERS = 16;
export const UNIT_MS = 50;
export const STRAGGLER = 5;
export const QUORUM = 14;
export const LIMITS = [1, 2, 4, 8, 16];
/** What the lesson printed (ms): [wait for all, quorum 14 of 16] for each limit, and the sum of all latencies. A recorded run on one machine; it is not re-run. */
export const RECORDED = { 1: [1231, 1153], 2: [746, 697], 4: [484, 373], 8: [436, 157], 16: [434, 81] };
export const RECORDED_SUM = 1118;

/** The 16 latencies in ms, as the lesson's program draws them. */
export function latencies() {
  const rng = pyRandom(4);
  const lat = Array.from({ length: WORKERS }, () => UNIT_MS * (0.8 + (1.2 - 0.8) * rng.random())); // random.uniform(0.8, 1.2)
  lat[STRAGGLER] = UNIT_MS * 8;
  return lat;
}

export const LAT = latencies();
export const SUM = LAT.reduce((a, b) => a + b, 0);

/** Runs the fan-out in order: each worker takes the slot that frees first (the semaphore's queue), then waits for `quorum` results; the rest are cut off or never start. */
export function fanout(limit, quorum = WORKERS, lat = LAT) {
  const free = Array(limit).fill(0);
  const rows = lat.map((ms, i) => {
    let slot = 0;
    for (let s = 1; s < limit; s += 1) if (free[s] < free[slot]) slot = s;
    const start = free[slot];
    free[slot] = start + ms;
    return { worker: i, ms, slot, start, end: start + ms };
  });
  const wall = rows.map((r) => r.end).sort((a, b) => a - b)[Math.min(quorum, lat.length) - 1];
  const done = rows.map((r) => {
    const status = r.end <= wall ? 'done' : r.start < wall ? 'cut' : 'never';
    return { ...r, status, shownEnd: status === 'done' ? r.end : status === 'cut' ? wall : null };
  });
  return { rows: done, wall, waves: Math.ceil(lat.length / limit), results: done.filter((r) => r.status === 'done').length, limit, quorum };
}

/** The lesson's recorded pair for a limit, or null when the lesson did not run it. */
export const recordedFor = (limit) => RECORDED[limit] || null;

/** The worker that ends the fan-out, if it is the straggler (adding slots cannot beat it). */
export const endedByStraggler = (run) => run.rows[STRAGGLER].status === 'done' && run.rows[STRAGGLER].end === run.wall;
