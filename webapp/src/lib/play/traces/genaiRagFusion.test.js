import test from 'node:test';
import assert from 'node:assert/strict';
import { BM25, DENSE, convex, inputs, merge, minmax, ranks, rrf } from './genaiRagFusion.js';
import { pyFixed } from './genaiPromptFormat.js';

// The expected values are what lesson 07's Program 1 printed (copied from the lesson text).

const four = (x) => pyFixed(x, 4);
const three = (x) => pyFixed(x, 3);
const show = (list) => list.map((r) => `${r.id} ${four(r.score)}`).join('  ');
const rounded = (o) => Object.fromEntries(Object.entries(o).map(([d, v]) => [d, Number(three(v))]));

test('the ranks of the two lists', () => {
  assert.deepEqual(ranks(BM25), { A: 1, B: 2, C: 3, D: 4, E: 5 });
  assert.deepEqual(ranks(DENSE), { B: 1, C: 2, D: 3, A: 4, E: 5 });
});

test('reciprocal rank fusion: k = 60 and k = 1', () => {
  assert.equal(show(rrf(BM25, DENSE, 60)), 'B 0.0325  A 0.0320  C 0.0320  D 0.0315  E 0.0308');
  assert.equal(show(rrf(BM25, DENSE, 1)), 'B 0.8333  A 0.7000  C 0.5833  D 0.4500  E 0.3333');
});

test('B edges A by 0.0005 at k = 60, and A and C differ in the sixth decimal (0.032018 and 0.032002)', () => {
  const r = rrf(BM25, DENSE, 60);
  assert.equal(four(r[0].score - r[1].score), '0.0005');
  assert.equal(pyFixed(r[1].score, 6), '0.032018');
  assert.equal(pyFixed(r[2].score, 6), '0.032002');
});

test('min-max scores of both lists', () => {
  assert.deepEqual(rounded(minmax(BM25)), { A: 1, B: 0.221, C: 0.214, D: 0.207, E: 0 });
  assert.deepEqual(rounded(minmax(DENSE)), { B: 1, C: 0.762, D: 0.476, A: 0.238, E: 0 });
});

test('convex combination: alpha 0.5 puts A first, alpha 0.8 puts B first', () => {
  assert.equal(show(convex(BM25, DENSE, 0.5)), 'A 0.6190  B 0.6107  C 0.4881  D 0.3417  E 0.0000');
  assert.equal(show(convex(BM25, DENSE, 0.8)), 'B 0.8443  C 0.6524  D 0.4224  A 0.3905  E 0.0000');
});

test('the outlier F: BM25 min-max drops A to 0.35 and F takes first place at alpha 0.5', () => {
  const { bm25 } = inputs(true);
  assert.deepEqual(rounded(minmax(bm25)), { A: 0.35, B: 0.077, C: 0.075, D: 0.072, E: 0, F: 1 });
  assert.equal(show(convex(bm25, inputs(true).dense, 0.5)), 'F 0.5476  B 0.5387  C 0.4185  A 0.2940  D 0.2743  E 0.0000');
});

test('merge() carries every column the piece shows, and the outlier leaves the original lists alone', () => {
  const m = merge(true, 60, 0.5);
  assert.deepEqual(Object.keys(m.bm25), ['A', 'B', 'C', 'D', 'E', 'F']);
  assert.equal(m.rb.F, 1);
  assert.equal(m.rd.F, 5);
  assert.equal(m.convex[0].id, 'F');
  assert.equal(Object.keys(BM25).length, 5, 'the constants are not changed');
  assert.equal(merge(false, 60, 0.5).rrf[0].id, 'B');
  assert.equal(merge(false, 60, 0.5).convex[0].id, 'A');
});
