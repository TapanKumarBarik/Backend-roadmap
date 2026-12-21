import test from 'node:test';
import assert from 'node:assert/strict';
import { windowMaxRun } from './windowMax.js';

const LECTURE = [1, 3, -1, -3, 5, 3, 6, 7];

test('the lecture example: windows of 3 over 1 3 -1 -3 5 3 6 7 have the maxima 3 3 5 5 6 7', () => {
  const run = windowMaxRun(LECTURE, 3);
  assert.deepEqual(run.out, [3, 3, 5, 5, 6, 7]);
});

test('the values at the positions in the deque always go down from the front to the back', () => {
  for (const s of windowMaxRun(LECTURE, 3).steps) {
    const values = s.deque.map((p) => LECTURE[p]);
    for (let j = 1; j < values.length; j++) assert.ok(values[j - 1] > values[j]);
  }
});

test('the deque never holds a position that has left the window once the step is finished', () => {
  const steps = windowMaxRun(LECTURE, 3).steps;
  for (const s of steps) {
    if (s.kind === 'answer') for (const p of s.deque) assert.ok(p > s.i - 3);
  }
});

test('the answers agree with looking at every window, on many small lists', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let t = 0; t < 300; t++) {
    const n = 1 + rnd(12);
    const k = 1 + rnd(n);
    const a = Array.from({ length: n }, () => rnd(9) - 4);
    const want = [];
    for (let s = 0; s + k <= n; s++) want.push(Math.max(...a.slice(s, s + k)));
    assert.deepEqual(windowMaxRun(a, k).out, want, `${a} k=${k}`);
  }
});

test('a descending list never drops from the back, and an ascending list drops the whole deque every time', () => {
  const down = windowMaxRun([5, 4, 3, 2, 1], 3);
  assert.equal(down.steps.filter((s) => s.kind === 'popBack').length, 0);
  const up = windowMaxRun([1, 2, 3, 4, 5], 3);
  assert.equal(up.steps.filter((s) => s.kind === 'popBack').length, 4);
  assert.deepEqual(up.out, [3, 4, 5]);
});

test('each position goes in once and out at most once, so the looks are at most twice the numbers; the slow way takes k per window', () => {
  const run = windowMaxRun(LECTURE, 3);
  assert.ok(run.looks <= 2 * LECTURE.length);
  assert.equal(run.slowLooks, 18);
});
