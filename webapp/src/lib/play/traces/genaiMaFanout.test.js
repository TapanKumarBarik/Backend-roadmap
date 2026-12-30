import test from 'node:test';
import assert from 'node:assert/strict';
import { LAT, LIMITS, QUORUM, RECORDED, RECORDED_SUM, STRAGGLER, SUM, WORKERS, endedByStraggler, fanout, latencies, recordedFor } from './genaiMaFanout.js';

// The sum of the latencies, the straggler, the waves and the measured columns are what lesson 02's Program 1 printed (copied from the lesson text). The ideal walls were computed by running the lesson's own
// latency code (random.seed(4)) in CPython and scheduling it with the same first-free-slot rule.

test('the latencies are the lesson\'s: sixteen workers, worker 5 takes 400 ms, and they sum to 1,118 ms', () => {
  assert.equal(LAT.length, WORKERS);
  assert.equal(LAT[STRAGGLER], 400);
  assert.equal(Math.round(SUM), RECORDED_SUM);
  assert.equal(RECORDED_SUM, 1118);
  assert.deepEqual(latencies(), LAT, 'deterministic');
  const python = [44.721, 42.063, 47.921, 43.099, 41.33, 400, 58.359, 56.009, 55.303, 44.439, 50.734, 45.534, 43.453, 42.124, 44.288, 58.55];
  LAT.forEach((ms, i) => assert.ok(Math.abs(ms - python[i]) < 0.001, `worker ${i}: ${ms}`));
  assert.ok(LAT.every((ms, i) => i === STRAGGLER || (ms >= 40 && ms <= 60)), 'every other call is 50 ms plus or minus 20 percent');
});

test('the waves are ceil(16 / limit): 16, 8, 4, 2, 1', () => {
  assert.deepEqual(LIMITS.map((l) => fanout(l).waves), [16, 8, 4, 2, 1]);
});

test('waiting for all: the wall time flattens at the straggler\'s 400 ms and no number of slots beats it', () => {
  const walls = LIMITS.map((l) => fanout(l).wall);
  assert.deepEqual(walls.map((w) => Math.round(w * 10) / 10), [1117.9, 583.7, 443.1, 400, 400]);
  assert.equal(fanout(1).wall, SUM, 'one slot is the sum of the latencies');
  assert.ok(walls.every((w) => w >= 400 - 1e-9));
  assert.equal(endedByStraggler(fanout(8)), true);
  assert.equal(endedByStraggler(fanout(16)), true);
  assert.equal(endedByStraggler(fanout(4)), true, 'with 4 slots it ends at 400 ms plus the wait before it started (443 ms)');
  assert.ok(Math.abs(fanout(4).rows[STRAGGLER].start - 43.1) < 0.1);
  assert.equal(endedByStraggler(fanout(4, QUORUM)), false);
});

test('a quorum of 14 of 16 cuts off the straggler: far less with 8 or 16 slots, much less help with 4', () => {
  const walls = LIMITS.map((l) => fanout(l, QUORUM).wall);
  assert.deepEqual(walls.map((w) => Math.round(w * 10) / 10), [1015.1, 525.1, 228.5, 102.6, 58.4]);
  const sixteen = fanout(16, QUORUM);
  assert.equal(sixteen.results, 14);
  assert.equal(sixteen.rows[STRAGGLER].status, 'cut');
  assert.equal(sixteen.rows.filter((r) => r.status === 'cut').length, 2, 'the straggler and one other are no longer waited for');
  assert.ok(fanout(4, QUORUM).wall > fanout(16, QUORUM).wall * 3, 'with 4 slots the straggler already took a slot');
});

test('the ideal times sit below the recorded ones, by less than 180 ms', () => {
  assert.deepEqual(RECORDED, { 1: [1231, 1153], 2: [746, 697], 4: [484, 373], 8: [436, 157], 16: [434, 81] });
  for (const limit of LIMITS) {
    const [all, quorum] = recordedFor(limit);
    assert.ok(fanout(limit).wall <= all && all - fanout(limit).wall < 180, `limit ${limit}, all`);
    assert.ok(fanout(limit, QUORUM).wall <= quorum && quorum - fanout(limit, QUORUM).wall < 180, `limit ${limit}, quorum`);
  }
  assert.equal(recordedFor(3), null);
});

test('a slot never runs two workers at once, a worker starts when a slot frees, and statuses add up', () => {
  for (const limit of [1, 3, 4, 16]) for (const q of [16, 14, 5]) {
    const run = fanout(limit, q);
    for (let s = 0; s < limit; s += 1) {
      const lane = run.rows.filter((r) => r.slot === s).sort((a, b) => a.start - b.start);
      for (let k = 1; k < lane.length; k += 1) assert.ok(lane[k].start >= lane[k - 1].end - 1e-9);
    }
    assert.ok(run.rows.filter((r) => r.status === 'done').length >= q, 'at least the quorum finished');
    assert.equal(run.rows.filter((r) => r.status === 'never').every((r) => r.shownEnd === null), true);
  }
});
