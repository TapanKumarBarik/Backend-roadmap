import test from 'node:test';
import assert from 'node:assert/strict';
import { lineRun } from './lines.js';

test('the line run gives 4 for the lecture points, the same as the lecture program', () => {
  const run = lineRun([[1, 1], [2, 2], [3, 3], [4, 1], [2, 3], [5, 5]]);
  assert.equal(run.best, 4);
  assert.equal(run.looks, 15);
  assert.equal(run.slow, 90);
});

test('three far points that are not on a line give 2, because the directions are whole numbers', () => {
  assert.equal(lineRun([[0, 0], [94911151, 94911150], [94911152, 94911151]]).best, 2);
});

test('opposite directions are one key: the step to (0, 0) and to (3, 3) from (2, 2) are both (1, 1)', () => {
  const run = lineRun([[2, 2], [0, 0], [3, 3]]);
  assert.equal(run.best, 3);
  const first = run.steps[1];
  assert.equal(first.flipped, true);
  assert.deepEqual([first.ndx, first.ndy], [1, 1]);
  assert.equal(run.steps[2].count, 2);
});

test('the line run agrees with the cross product on random points', () => {
  let seed = 5;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 300; round++) {
    const seen = new Set();
    const points = [];
    const want = next() % 15;
    while (points.length < want) {
      const p = [(next() % 7) - 3, (next() % 7) - 3];
      if (!seen.has(`${p}`)) { seen.add(`${p}`); points.push(p); }
    }
    let slow = Math.min(points.length, 2);
    for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
      let on = 0;
      for (const q of points) if ((points[j][0] - points[i][0]) * (q[1] - points[i][1]) === (points[j][1] - points[i][1]) * (q[0] - points[i][0])) on++;
      slow = Math.max(slow, on);
    }
    assert.equal(lineRun(points).best, slow, JSON.stringify(points));
  }
});

test('a vertical line is the key (0, 1)', () => {
  const run = lineRun([[2, 0], [2, 2], [2, 4]]);
  assert.deepEqual([run.steps[1].ndx, run.steps[1].ndy], [0, 1]);
  assert.equal(run.best, 3);
});
