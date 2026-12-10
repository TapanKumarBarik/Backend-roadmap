import test from 'node:test';
import assert from 'node:assert/strict';
import { hashTable, lookup, pairLookup, totalTwice } from './hashing.js';

// The numbers below are the ones lecture 19 prints (its first example, the two-sum cases and the running totals), so the pieces and the lecture cannot drift apart.

test('the eight keys in seven buckets land where the lecture says, with three collisions and a longest chain of three', () => {
  const run = hashTable([18, 41, 22, 44, 59, 32, 31, 73], 7);
  assert.deepEqual(run.buckets, [[], [22], [44], [59, 31, 73], [18, 32], [], [41]]);
  assert.equal(run.collisions, 3, '31, 73 and 32 each joined a bucket that was not empty');
  assert.equal(run.longest, 3);
  assert.equal(run.used, 5);
  assert.equal(run.looks, 12, 'finding every key once: 1 + 1 + (1 + 2 + 3) + (1 + 2) + 1');
  assert.equal(run.steps.length, 8 + 2, 'a start, a step for each key and the end');
  assert.deepEqual(run.steps[0].buckets, [[], [], [], [], [], [], []]);
  const fifth = run.steps[5];
  assert.deepEqual([fifth.key, fifth.bucket, fifth.before, fifth.collided], [59, 3, [], false]);
  const seventh = run.steps[7];
  assert.deepEqual([seventh.key, seventh.bucket, seventh.before, seventh.collided], [31, 3, [59], true]);
  assert.equal(run.steps.at(-1).collisions, 3);
});

test('a lookup compares the keys of one bucket, up to and including the one it wants: 73 takes 3, 18 takes 1, an absent 100 takes the 1 in its bucket', () => {
  const { buckets } = hashTable([18, 41, 22, 44, 59, 32, 31, 73], 7);
  assert.deepEqual(lookup(buckets, 73), { found: true, looks: 3 });
  assert.deepEqual(lookup(buckets, 18), { found: true, looks: 1 });
  assert.deepEqual(lookup(buckets, 100), { found: false, looks: 1 });
  assert.deepEqual(lookup(buckets, 5), { found: false, looks: 0 }, 'an empty bucket answers at once');
});

test('more buckets spread the same keys out, and keys that are all multiples of the number of buckets pile into one', () => {
  const spread = hashTable([18, 41, 22, 44, 59, 32, 31, 73], 31);
  assert.equal(spread.collisions, 0, 'with 31 buckets every one of the eight keys has a bucket of its own');
  assert.equal(spread.looks, 8);
  const piled = hashTable([7, 14, 21, 28, 35, 42, 49, 56], 7);
  assert.equal(piled.longest, 8);
  assert.equal(piled.used, 1);
  assert.equal(piled.looks, 36, 'a table of one chain is a list: 1 + 2 + ... + 8');
  const one = hashTable([5, 6, 7], 1);
  assert.deepEqual(one.buckets, [[5, 6, 7]], 'one bucket is a plain list');
});

test('two-sum in one pass: the lecture\'s four cases', () => {
  assert.deepEqual(pairLookup([2, 7, 11, 15], 9).pair, [0, 1]);
  assert.equal(pairLookup([2, 7, 11, 15], 9).lookups, 2, 'found at the second value, after two lookups');
  assert.deepEqual(pairLookup([3, 2, 4], 6).pair, [1, 2], 'not 3 + 3: the first 3 is stored only after it has looked');
  assert.deepEqual(pairLookup([3, 3], 6).pair, [0, 1]);
  const none = pairLookup([1, 2, 3], 7);
  assert.equal(none.pair, null);
  assert.equal(none.lookups, 3, 'with no pair every value is looked up once: n lookups, not n(n - 1) / 2 sums');
  assert.equal(none.steps.at(-1).kind, 'none');
});

test('two-sum shows what it knows at each step: the table holds only the values already passed', () => {
  const run = pairLookup([3, 2, 4], 6);
  assert.deepEqual(run.steps.map((s) => s.kind), ['start', 'miss', 'miss', 'found']);
  assert.deepEqual(run.steps[1].seen, [], 'the first value finds an empty table');
  assert.deepEqual(run.steps[2].seen, [[3, 0]]);
  assert.deepEqual([run.steps[2].value, run.steps[2].need], [2, 4]);
  assert.deepEqual(run.steps[3].seen, [[3, 0], [2, 1]]);
  assert.deepEqual([run.steps[3].value, run.steps[3].need, run.steps[3].at], [4, 2, 1], 'the 4 needs a 2, and a 2 is in the table at index 1');
});

test('the running totals of the lecture\'s nine values: 0 3 7 0 1 4 7 8 4 9, three repeats, the longest zero-sum run is a[2..5]', () => {
  const run = totalTwice([3, 4, -7, 1, 3, 3, 1, -4, 5]);
  assert.deepEqual(run.totals, [0, 3, 7, 0, 1, 4, 7, 8, 4, 9]);
  const repeats = run.steps.filter((s) => s.kind === 'repeat').map((s) => [s.k, s.total, s.start, s.length, s.better]);
  assert.deepEqual(repeats, [[3, 0, 0, 3, true], [6, 7, 2, 4, true], [8, 4, 5, 3, false]]);
  assert.equal(run.best, 4);
  assert.deepEqual(run.where, [2, 5]);
  assert.equal(run.steps.length, 1 + 9 + 1, 'a start, a step for each value, the end');
  assert.deepEqual(run.steps.at(-1).where, [2, 5]);
});

test('a total that repeats right away, a zero by itself, and a list with no zero-sum run', () => {
  const early = totalTwice([2, -2, 5, 1]);
  assert.deepEqual(early.totals, [0, 2, 0, 5, 6]);
  assert.deepEqual([early.best, early.where], [2, [0, 1]], 'the total 0 is already in the table before the first value');
  const zero = totalTwice([5, 0, 2]);
  assert.deepEqual(zero.totals, [0, 5, 5, 7]);
  assert.deepEqual([zero.best, zero.where], [1, [1, 1]], 'a single 0 is a run of length one');
  const none = totalTwice([1, 2, 3, 4]);
  assert.deepEqual([none.best, none.where], [0, null]);
  assert.equal(none.steps.filter((s) => s.kind === 'repeat').length, 0);
});

test('keeping the first k of a total (not the latest) is what makes the run the longest', () => {
  // totals 0 1 0 1 0: the total 0 is at k = 0, 2 and 4, so the longest run is the whole list of four
  const run = totalTwice([1, -1, 1, -1]);
  assert.equal(run.best, 4);
  assert.deepEqual(run.where, [0, 3]);
});
