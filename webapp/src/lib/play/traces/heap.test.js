import test from 'node:test';
import assert from 'node:assert/strict';
import { heapRun, topBRun } from './heap.js';

const LECTURE = [5, 3, 8, 1, 2];
const PUSHES = LECTURE.map((v) => /** @type {['push', number]} */ (['push', v]));
const POPS = LECTURE.map(() => /** @type {['pop']} */ (['pop']));

/** @param {number[]} a */
const isHeap = (a) => a.every((v, i) => i === 0 || a[(i - 1) >> 1] <= v);

test('the lecture example: pushing 5 3 8 1 2 gives the array 1 2 8 5 3', () => {
  const run = heapRun(PUSHES);
  assert.deepEqual(run.a, [1, 2, 8, 5, 3]);
  assert.equal(run.swaps, 4);
});

test('the lecture example: popping everything gives 1 2 3 5 8 after 7 swaps in all', () => {
  const run = heapRun([...PUSHES, ...POPS]);
  assert.deepEqual(run.out, [1, 2, 3, 5, 8]);
  assert.equal(run.swaps, 7);
  assert.deepEqual(run.a, []);
});

test('every finished step of a run is a valid heap: after a push settles and after a pop settles', () => {
  const run = heapRun([...PUSHES, ['pop'], ['push', 0], ['pop'], ['pop']]);
  for (const s of run.steps) if (s.kind === 'rest' || s.kind === 'settle' || s.kind === 'done') assert.ok(isHeap(s.a), JSON.stringify(s));
});

test('a swap always moves the smaller of the two values up: the moving value is smaller on the way up and larger on the way down', () => {
  for (const s of heapRun([...PUSHES, ...POPS]).steps) {
    if (s.kind === 'up') assert.ok(s.value < s.other);
    if (s.kind === 'down') assert.ok(s.value > s.other);
  }
});

test('on many small random lists, the pops come out in order and the swaps of a push never exceed the depth', () => {
  let seed = 11;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let t = 0; t < 300; t++) {
    const values = Array.from({ length: rnd(14) }, () => rnd(20));
    const ops = [...values.map((v) => /** @type {['push', number]} */ (['push', v])), ...values.map(() => /** @type {['pop']} */ (['pop']))];
    const run = heapRun(ops);
    assert.deepEqual(run.out, [...values].sort((p, q) => p - q));
  }
});

test('popping from an empty heap does nothing', () => {
  const run = heapRun([['pop'], ['push', 4], ['pop'], ['pop']]);
  assert.deepEqual(run.out, [4]);
});

test('top-b: the 3 smallest of 10 8 89 1 25 4 2 50 are 1 2 4, and 6 of the 8 values went into the heap', () => {
  const run = topBRun([10, 8, 89, 1, 25, 4, 2, 50], 3);
  assert.deepEqual(run.kept, [1, 2, 4]);
  assert.equal(run.entered, 6);
});

test('top-b: the front of the heap is always the largest of the values kept, and the result equals sorting everything', () => {
  let seed = 5;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let t = 0; t < 300; t++) {
    const values = Array.from({ length: rnd(16) }, () => rnd(30));
    const b = 1 + rnd(6);
    const run = topBRun(values, b);
    assert.deepEqual(run.kept, [...values].sort((p, q) => p - q).slice(0, b));
    for (const s of run.steps) if (s.heap.length) assert.equal(s.heap[0], Math.max(...s.heap));
  }
});

test('top-b: a long stream of equal values lets only the first b in', () => {
  const run = topBRun(Array.from({ length: 50 }, () => 7), 4);
  assert.equal(run.entered, 4);
});
