import test from 'node:test';
import assert from 'node:assert/strict';
import { CABLES, kruskalFrames, primFrames, floydFrames, mazeFrames, GOAL } from './graphs5.js';

const pairs = (list) => list.map((i) => CABLES[i].slice(0, 2));

test('Kruskal takes five cables for 15, and skips 1-4 because 1 and 4 are already joined', () => {
  const frames = kruskalFrames();
  const end = frames.at(-1);
  assert.equal(frames.length, 7);
  assert.deepEqual(pairs(end.taken), [[1, 3], [4, 6], [2, 5], [3, 6], [2, 3]]);
  assert.deepEqual(pairs(end.rejected), [[1, 4]]);
  assert.equal(end.total, 15);
  assert.equal(frames[0].groups.length, 6);
  assert.deepEqual(end.groups.map((g) => [...g].sort()), [[1, 2, 3, 4, 5, 6]]);
  assert.deepEqual(frames[3].groups.map((g) => g.length), [2, 2, 2]);
  assert.deepEqual(frames[4].groups.map((g) => g.length).sort(), [2, 4]);
  assert.deepEqual(frames.map((f) => f.total), [0, 1, 3, 6, 10, 10, 15]);
});

test('Prim from town 1 adds towns 3, 6, 4, 2, 5 and also totals 15', () => {
  const frames = primFrames();
  const end = frames.at(-1);
  assert.equal(frames.length, 6);
  assert.deepEqual(pairs(end.taken), [[1, 3], [3, 6], [4, 6], [2, 3], [2, 5]]);
  assert.deepEqual(frames.map((f) => f.inside.length), [1, 2, 3, 4, 5, 6]);
  assert.equal(end.total, 15);
  assert.deepEqual(frames.slice(1).map((f) => f.total), [1, 5, 7, 12, 15]);
  // each frame lists the cables that leave the tree after the pick (none at the end)
  assert.deepEqual(end.candidates, []);
  assert.equal(frames[0].candidates.length, 3);
});

test('Floyd-Warshall: 1 to 4 costs 12 after town 2, 9 after town 3, and the table is the lecture\'s', () => {
  const frames = floydFrames();
  assert.equal(frames.length, 6);
  assert.deepEqual(frames.map((f) => f.d[0][3]), [Infinity, Infinity, 12, 9, 9, 9]);
  assert.deepEqual(frames.at(-1).d.map((row) => row.map((v) => (v === Infinity ? -1 : v))),
    [[0, 4, 7, 9, -1], [4, 0, 3, 5, -1], [7, 3, 0, 2, -1], [9, 5, 2, 0, -1], [-1, -1, -1, -1, 0]]);
  assert.deepEqual(frames[2].changed.filter(([i, j]) => i < j).map(([i, j, b, a]) => [i, j, b, a]), [[1, 3, 9, 7], [1, 4, Infinity, 12]]);
  assert.equal(frames[1].changed.length, 0);
  assert.equal(frames[4].changed.length, 0);
});

test('the rolling maze: the heap settles 8 stops and finds 6; counting rolls finds a 12-cell route', () => {
  const heap = mazeFrames('cells');
  const last = heap.at(-1);
  assert.equal(last.current.d, 6);
  assert.deepEqual([last.current.r, last.current.c], GOAL);
  assert.equal(last.settled.length, 8);
  assert.deepEqual(last.route, [[0, 5], [0, 4], [3, 4], [3, 3], [4, 3]]);
  const queue = mazeFrames('rolls');
  const end = queue.at(-1);
  assert.equal(end.route.length - 1, 4);
  assert.match(end.note, /12 cells/);
  assert.deepEqual(end.route.at(-1), GOAL);
  // a stop is settled once
  const seen = new Set(last.settled.map((s) => s.r + ',' + s.c));
  assert.equal(seen.size, last.settled.length);
});
