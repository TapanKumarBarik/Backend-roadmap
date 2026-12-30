import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_ROWS, plan, treeCalls } from './genaiMaSpawn.js';
import { pyFixed } from './genaiPromptFormat.js';

// Expected values: the worked example of lesson 15, Program 4 and Lab step 2 (copied from the lesson text; every row is also in LESSON_ROWS).

test('the sum of b^i: 341 calls for b = 4, d = 4 and 5,461 for d = 6', () => {
  assert.equal(treeCalls(4, 4), 341);
  assert.equal(treeCalls(4, 6), 5461);
  assert.equal(treeCalls(2, 10), 2047);
  assert.deepEqual(plan({ b: 4, d: 4 }).byDepth, [1, 4, 16, 64, 256]);
});

test('Program 4 and Lab step 2: every printed row is reproduced', () => {
  assert.equal(LESSON_ROWS.length, 12);
  for (const row of LESSON_ROWS) {
    const r = plan(row.set);
    assert.equal(r.calls, row.calls, `${row.id} calls`);
    if (row.leaves !== undefined) assert.equal(r.leaves, row.leaves, `${row.id} leaves`);
    if (row.refused !== undefined) assert.equal(r.refused, row.refused, `${row.id} refused`);
    if (row.coverage !== undefined) assert.equal(pyFixed(r.coverage, 3), row.coverage, `${row.id} coverage`);
  }
});

test('Program 4: with no budget all 256 leaves are done; a budget of 30 leaves 20 of 256; a depth limit of 2 finishes no leaf', () => {
  const none = plan({ b: 4, d: 4 });
  assert.deepEqual([none.leaves, none.wanted, none.coverage], [256, 256, 1]);
  const capped = plan({ b: 4, d: 4, maxCalls: 30 });
  assert.deepEqual([capped.calls, capped.leaves, capped.wanted, capped.refused], [30, 20, 256, 11]);
  const shallow = plan({ b: 4, d: 4, maxDepth: 2 });
  assert.deepEqual([shallow.calls, shallow.leaves, shallow.refused], [21, 0, 64]);
  assert.deepEqual(shallow.byDepth, [1, 4, 16, 0, 0]);
});

test('Lab step 2: sharing the budget covers everything with 21 calls of 30 and 85 of 100; refusing covers 7.8 percent, degrading 9.4', () => {
  assert.equal(plan({ b: 4, d: 4, maxCalls: 30, strategy: 'share' }).coverage, 1);
  assert.equal(plan({ b: 4, d: 4, maxCalls: 30, strategy: 'share' }).calls, 21);
  assert.equal(plan({ b: 4, d: 4, maxCalls: 100, strategy: 'share' }).calls, 85);
  assert.equal(pyFixed(plan({ b: 4, d: 4, maxCalls: 30, strategy: 'refuse' }).coverage, 3), '0.078');
  assert.equal(pyFixed(plan({ b: 4, d: 4, maxCalls: 30, strategy: 'degrade' }).coverage, 3), '0.094');
});

test('a call limit is never exceeded, and a deep tree with no call limit is not walked', () => {
  for (const strategy of ['refuse', 'degrade', 'share']) {
    for (const maxCalls of [1, 7, 30, 100, 399]) assert.ok(plan({ b: 4, d: 6, maxCalls, strategy }).calls <= maxCalls);
  }
  assert.equal(plan({ b: 6, d: 10 }).calls, treeCalls(6, 10));
  assert.equal(plan({ b: 6, d: 10, maxDepth: 3 }).calls, treeCalls(6, 3));
  assert.equal(plan({ b: 6, d: 10, maxDepth: 3 }).refused, 6 ** 4);
});

test('a depth limit larger than the tree changes nothing, and a limit of one call pays only the root', () => {
  assert.deepEqual(plan({ b: 4, d: 2, maxDepth: 5 }), plan({ b: 4, d: 2 }));
  const one = plan({ b: 4, d: 4, maxCalls: 1 });
  assert.deepEqual([one.calls, one.leaves, one.refused], [1, 0, 4]);
});
