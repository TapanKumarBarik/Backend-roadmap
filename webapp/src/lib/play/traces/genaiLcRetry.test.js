import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, PRESETS, PROGRAM_2, RECORDED, ladder, maxRequests, recordedFor, worstCase, worstOf } from './genaiLcRetry.js';

// Expected values are what lesson 00 printed: Program 2 (the four rows of amplification.py), Program 1's recorded run, the 36 of Checkpoint 1 and the 4 of the "change one thing" row.

test('Program 2: the four rows give 3, 9, 27 and 3 requests and 31.5, 129.5, 453.5 and 31.5 seconds', () => {
  for (const row of PROGRAM_2) {
    const { attempts, seconds } = worstCase(row.layers);
    assert.equal(attempts, row.requests, row.label);
    assert.equal(seconds.toFixed(1), row.seconds.toFixed(1), row.label);
  }
});

test('the starting point of the sliders is the lesson\'s 3 x 3 x 3 = 27 requests, in 453.5 s of worst case', () => {
  assert.deepEqual(DEFAULTS, { sdk: 3, framework: 3, worker: 3 });
  assert.equal(maxRequests(DEFAULTS), 27);
  assert.equal(worstOf(DEFAULTS).seconds.toFixed(1), '453.5');
});

test('the worst wall time is attempts x 10 s plus the shared backoff: no wait for one attempt', () => {
  assert.deepEqual(worstCase([]), { attempts: 1, seconds: 10 });
  assert.equal(worstCase([1]).seconds, 20.5);
});

test('Checkpoint 1: 3 x 4 x 3 = 36 requests; the lab\'s "change one thing": max_retries=1 with two attempts is 2 x 2 = 4', () => {
  assert.equal(maxRequests({ sdk: 3, framework: 4, worker: 3 }), 36);
  assert.equal(maxRequests({ sdk: 2, framework: 2, worker: 1 }), 4);
});

test('every row of Program 1 is the product of its layers, and the lesson\'s eight counts are 3, 1, 3, 1, 9, 3, 27, 3', () => {
  assert.deepEqual(RECORDED.map((r) => r.requests), [3, 1, 3, 1, 9, 3, 27, 3]);
  for (const r of RECORDED) assert.equal(maxRequests(r.attempts), r.requests, r.label);
});

test('Program 1\'s recorded seconds are the ones the lesson pasted', () => {
  assert.deepEqual(RECORDED.map((r) => r.seconds), [0.08, 0.02, 0.02, 0, 3.55, 3.87, 11.32, 0.01]);
});

test('recordedFor finds the recorded rows of a slider position, and none for a position the lesson did not run', () => {
  assert.deepEqual(recordedFor({ sdk: 3, framework: 3, worker: 3 }).map((r) => r.requests), [27]);
  assert.equal(recordedFor({ sdk: 3, framework: 1, worker: 1 }).length, 2, 'the SDK and ChatOpenAI rows with defaults are one position');
  assert.deepEqual(recordedFor({ sdk: 2, framework: 2, worker: 1 }), []);
});

test('the ladder multiplies from the outside in: 3 jobs, 9 model calls, 27 requests', () => {
  assert.deepEqual(ladder(DEFAULTS).map((x) => [x.layer, x.attempts, x.below]), [['worker', 3, 3], ['framework', 3, 9], ['sdk', 3, 27]]);
});

test('the presets are the lesson\'s own rows: 3, 9, 27, 3, 36 and 4 requests', () => {
  assert.deepEqual(PRESETS.map((p) => maxRequests(p.attempts)), [3, 9, 27, 3, 36, 4]);
});

test('worst cases beyond the lesson\'s rows, from running amplification.py here: 36 requests in 615.5 s, 4 in 43.5 s', () => {
  assert.deepEqual(worstOf({ sdk: 3, framework: 4, worker: 3 }), { attempts: 36, seconds: 615.5 });
  assert.deepEqual(worstOf({ sdk: 2, framework: 2, worker: 1 }), { attempts: 4, seconds: 43.5 });
});
