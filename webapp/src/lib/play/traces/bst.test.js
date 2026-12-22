import test from 'node:test';
import assert from 'node:assert/strict';
import { neighborTrace, seats } from './bst.js';

test('seat 5 tightens both neighbors before the search runs out of links', () => {
  const frames = neighborTrace(5);
  assert.deepEqual(frames.slice(1, -1).map((f) => seats[f.at].key), [8, 3, 6, 4]);
  assert.deepEqual(frames.map((f) => [f.floor, f.ceil]),
    [[null, null], [null, 8], [3, 8], [3, 6], [4, 6], [4, 6]]);
});

test('exact matches, gaps and both extremes agree with scanning the keys', () => {
  const keys = seats.map((s) => s.key).sort((a, b) => a - b);
  for (let x = 0; x <= 20; x++) {
    const result = neighborTrace(x).at(-1);
    assert.equal(result.floor, keys.filter((k) => k <= x).pop() ?? null);
    assert.equal(result.ceil, keys.find((k) => k >= x) ?? null);
  }
});
