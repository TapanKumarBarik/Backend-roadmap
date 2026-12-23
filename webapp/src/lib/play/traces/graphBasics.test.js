import test from 'node:test';
import assert from 'node:assert/strict';
import { walk, flood } from './graphBasics.js';

test('first parent of stop 6 depends on exploring a layer or a branch', () => {
  const bfs = walk(false);
  const dfs = walk(true);
  assert.deepEqual(bfs[2].pending, [3,4]);
  assert.deepEqual(bfs.at(-1).order, [1,2,3,4,6,5]);
  assert.deepEqual(dfs.at(-1).order, [1,2,4,5,6,3]);
  assert.equal(bfs.at(-1).parent[6], 3);
  assert.equal(dfs.at(-1).parent[6], 5);
  assert.ok(dfs.some(s => s.note.includes('Skip 5 → 2')));
  for (const step of bfs.concat(dfs)) {
    assert.equal(new Set(step.pending).size, step.pending.length);
    assert.equal(step.parent[7], undefined);
  }
  assert.deepEqual(dfs.at(-1).pending, []);
  assert.deepEqual(dfs[0].pending, [1]);
});

test('diagonal links merge four islands but leave the lower right cell alone', () => {
  for (const corners of [false,true]) {
    const steps = flood(corners);
    const end = steps.at(-1);
    assert.equal(end.count, corners ? 2 : 5);
    assert.equal(steps[0].labels.flat().filter(Boolean).length, 0);
    assert.deepEqual(end.labels.flat().filter(Boolean), corners ? [1,1,1,1,1,1,1,2] : [1,1,2,1,3,3,4,5]);
    assert.equal(new Set(steps.slice(1,-1).map(f => [f.r,f.c].join())).size, 8);
  }
});
