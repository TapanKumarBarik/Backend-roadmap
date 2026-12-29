import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPACITIES, RATE, SCENARIOS, accepted, replay, run } from './genaiApiBucket.js';

// Expected values are what Section 4 of lesson 16 printed (and what running its program here printed): the 2 x 2 table of accepted requests and the eleven rows of the refill table.

test('60 requests per minute is 1 per second', () => {
  assert.equal(RATE, 1);
  assert.deepEqual(CAPACITIES, [60, 1]);
});

test('the lesson\'s first table: a bucket of 60 takes 10 of 10 in the burst and 10 of 10 one a second; a bucket of 1 takes 1 of 10 in the burst and 10 of 10 one a second', () => {
  assert.equal(accepted(run('burst', 60)), 10);
  assert.equal(accepted(run('steady', 60)), 10);
  assert.equal(accepted(run('burst', 1)), 1);
  assert.equal(accepted(run('steady', 1)), 10);
});

test('the burst is ten requests 0.05 s apart and the steady run is ten requests one second apart', () => {
  assert.equal(SCENARIOS[0].times.length, 10);
  assert.ok(Math.abs(SCENARIOS[0].times[9] - 0.45) < 1e-9);
  assert.deepEqual(SCENARIOS[1].times, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('a bucket of 1 refuses the nine requests that follow the first within half a second: the level is only 0.05 s x 1 per second at the second request', () => {
  const rows = run('burst', 1);
  assert.deepEqual(rows.map((r) => r.accepted), [true, false, false, false, false, false, false, false, false, false]);
  assert.equal(rows[1].before.toFixed(2), '0.05');
});

test('the refill table, line by line: five accepted at t=0 (levels 4 to 0), then t=0 rejected, 0.5 rejected, 1.0 accepted, 1.5 rejected, 2.0 accepted, 2.5 rejected', () => {
  const rows = run('refill', 5);
  // [time, accepted, level after]: the eleven lines of the lesson's output, with its printed levels
  const printed = [[0, true, '4.00'], [0, true, '3.00'], [0, true, '2.00'], [0, true, '1.00'], [0, true, '0.00'], [0, false, '0.00'],
    [0.5, false, '0.50'], [1, true, '0.00'], [1.5, false, '0.50'], [2, true, '0.00'], [2.5, false, '0.50']];
  assert.deepEqual(rows.map((r) => [r.t, r.accepted, r.level.toFixed(2)]), printed);
  assert.equal(accepted(rows), 7);
});

test('the level never goes above the capacity, and a refill is capped: a bucket of 5 left alone for 100 s holds 5', () => {
  const rows = replay(1, 5, [0, 100]);
  assert.equal(rows[1].before, 5);
  assert.equal(rows[1].level, 4);
});

test('the refill scenario has a bucket of 5 only, at 1 per second', () => {
  const s = SCENARIOS[2];
  assert.deepEqual([s.capacities, s.rate, s.times.length], [[5], 1, 11]);
});
