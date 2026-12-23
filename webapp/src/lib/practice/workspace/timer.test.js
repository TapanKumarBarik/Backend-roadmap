import test from 'node:test';
import assert from 'node:assert/strict';
import { IDLE, clock, elapsed, isRunning, isUp, pause, recordBest, reset, setUp, shown, start, wasUsed } from './timer.js';

test('the clock reads minutes and seconds, and hours only when there are some', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(725000), '12:05');
  assert.equal(clock(3723000), '1:02:03');
  assert.equal(clock(-5), '0:00');
  assert.equal(clock(undefined), '0:00');
  assert.equal(clock(999), '0:00');
});

test('a stopwatch counts while it runs and holds while it is paused', () => {
  let t = setUp('stopwatch');
  assert.equal(isRunning(t), false);
  t = start(t, 1000);
  assert.equal(elapsed(t, 4000), 3000);
  t = pause(t, 5000);
  assert.equal(elapsed(t, 90000), 4000, 'paused: the time stops');
  t = start(t, 100000);
  assert.equal(elapsed(t, 101500), 5500, 'and carries on from where it was');
  assert.equal(shown(t, 101500), 5500);
});

test('a countdown shows the time left and says when it is up', () => {
  const t = start(setUp('countdown', 15), 0);
  assert.equal(shown(t, 60000), 14 * 60000);
  assert.equal(isUp(t, 60000), false);
  assert.equal(shown(t, 16 * 60000), 0, 'never below zero');
  assert.equal(isUp(t, 15 * 60000), true);
  assert.equal(isUp(setUp('stopwatch'), 1e12), false);
});

test('reset puts the time back and keeps the kind; off stays off and cannot start', () => {
  const t = pause(start(setUp('countdown', 30), 0), 5000);
  const r = reset(t);
  assert.deepEqual([r.mode, r.limitMs, r.elapsedMs, r.startedAt], ['countdown', 1800000, 0, null]);
  assert.equal(reset(IDLE), IDLE);
  assert.equal(start(IDLE, 5), IDLE);
  assert.equal(pause(IDLE, 5), IDLE);
});

test('a timer is "used" once it has run, and an off timer never is', () => {
  assert.equal(wasUsed(IDLE, 1e9), false);
  assert.equal(wasUsed(setUp('stopwatch'), 1e9), false, 'set up but never started');
  assert.equal(wasUsed(start(setUp('stopwatch'), 0), 2000), true);
});

test('the best time is kept only when it is faster, and the first time is the best', () => {
  const first = recordBest({}, 'two-sum', 612300);
  assert.deepEqual(first, { times: { 'two-sum': 612000 }, best: 612000, improved: true });
  const slower = recordBest(first.times, 'two-sum', 700000);
  assert.deepEqual([slower.best, slower.improved, slower.times === first.times], [612000, false, true]);
  const faster = recordBest(first.times, 'two-sum', 500000);
  assert.deepEqual([faster.best, faster.improved, faster.times['two-sum']], [500000, true, 500000]);
  assert.equal(recordBest(null, 'x', 100).times.x, 1000, 'never under a second');
  assert.equal(first.times['two-sum'], 612000, 'the old record is not changed');
});
