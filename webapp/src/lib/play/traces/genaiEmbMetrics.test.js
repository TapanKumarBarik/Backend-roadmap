import test from 'node:test';
import assert from 'node:assert/strict';
import { DOCS, LAB_B, QUERY, THRESHOLDS, agree, convert, cos, dot, l2, norm, score, unit } from './genaiEmbMetrics.js';

// Expected values are what lesson 03 printed: the table of Section 3 and Part 1, the lab's prediction, the conversion table of Part 2 and Checkpoint 2. Python's own run of the lesson's program is the source.
const f3 = (x) => x.toFixed(3);

test('Part 1, raw vectors: lengths, dot products, cosines and L2 distances of A, B, C, D (rounded to 3 places like the program)', () => {
  const { rows } = score(QUERY, DOCS);
  assert.deepEqual(rows.map((r) => f3(r.norm)), ['4.079', '0.922', '2.500', '0.949']);
  assert.deepEqual(rows.map((r) => f3(r.dot)), ['4.160', '0.940', '2.300', '0.480']);
  assert.deepEqual(rows.map((r) => f3(r.cos)), ['1.000', '1.000', '0.902', '0.496']);
  assert.deepEqual(rows.map((r) => f3(r.l2)), ['3.059', '0.100', '1.640', '0.990']);
  assert.equal(rows[1].cos.toFixed(4), '0.9998', 'B is 0.99977: the lesson writes 0.9997, which is that number cut, not rounded');
});

test('Part 1, raw vectors: three rankings, A > C > B > D by dot product, A > B > C > D by cosine, B > D > C > A by L2', () => {
  const { rankings } = score(QUERY, DOCS);
  assert.deepEqual(rankings.dot, ['A', 'C', 'B', 'D']);
  assert.deepEqual(rankings.cosine, ['A', 'B', 'C', 'D']);
  assert.deepEqual(rankings.l2, ['B', 'D', 'C', 'A']);
  assert.equal(agree(rankings), false);
});

test('Part 1, after dividing every vector by its length: the vectors, dot = cosine and the L2 distances 0.000, 0.021, 0.442, 1.004, one ranking A > B > C > D', () => {
  const { rows, rankings } = score(QUERY, DOCS, true);
  assert.deepEqual(rows.map((r) => r.v.map((x) => Number(x.toFixed(3)))), [[0.981, 0.196], [0.976, 0.217], [0.8, 0.6], [0.316, 0.949]]);
  assert.deepEqual(rows.map((r) => f3(r.norm)), ['1.000', '1.000', '1.000', '1.000']);
  assert.deepEqual(rows.map((r) => f3(r.dot)), ['1.000', '1.000', '0.902', '0.496']);
  assert.deepEqual(rows.map((r) => f3(r.cos)), ['1.000', '1.000', '0.902', '0.496']);
  assert.deepEqual(rows.map((r) => f3(r.l2)), ['0.000', '0.021', '0.442', '1.004']);
  for (const key of ['dot', 'cosine', 'l2']) assert.deepEqual(rankings[key], ['A', 'B', 'C', 'D']);
  assert.equal(agree(rankings), true);
});

test('Step 1 by hand: q . C = 2.300, |C| = 2.500 and the cosine 2.300 / (2.500 x 1.0198) = 0.902', () => {
  const C = DOCS[2].v;
  assert.equal(f3(dot(QUERY, C)), '2.300');
  assert.equal(f3(norm(C)), '2.500');
  assert.equal(f3(norm(QUERY)), '1.020');
  assert.equal(f3(cos(QUERY, C)), '0.902');
});

test('Change one thing: B = [0.5, 0.1] gives dot 0.520, cosine 1.000, L2 0.510 and the same three rankings as before', () => {
  const docs = DOCS.map((d) => (d.id === 'B' ? { id: 'B', v: LAB_B } : d));
  const { rows, rankings } = score(QUERY, docs);
  assert.equal(f3(rows[1].dot), '0.520');
  assert.equal(f3(rows[1].cos), '1.000');
  assert.ok(Math.abs(rows[1].cos - 1) < 1e-12, '[0.5, 0.1] is exactly half of the query, so the cosine is 1 to rounding (the lesson writes it as 0.99999)');
  assert.equal(f3(rows[1].l2), '0.510');
  assert.deepEqual(rankings.dot, ['A', 'C', 'B', 'D']);
  assert.deepEqual(rankings.cosine, ['A', 'B', 'C', 'D']);
  assert.deepEqual(rankings.l2, ['B', 'D', 'C', 'A']);
});

test('Part 2, the conversion table for unit vectors: distance 1 - t and the L2 limit sqrt(2 - 2t), seven rows', () => {
  const got = THRESHOLDS.map((t) => { const c = convert(t); return [t, Number(c.distance.toFixed(2)), Number(c.l2.toFixed(4))]; });
  assert.deepEqual(got, [[0.95, 0.05, 0.3162], [0.9, 0.1, 0.4472], [0.85, 0.15, 0.5477], [0.8, 0.2, 0.6325], [0.7, 0.3, 0.7746], [0.5, 0.5, 1.0], [0, 1.0, 1.4142]]);
});

test('an L2 limit of 0.85 (the common slip, Checkpoint 2) admits every cosine from 0.63875 up', () => {
  assert.equal(convert(0.85).admitted.toFixed(5), '0.63875');
});

test('the identity behind the table: for unit vectors L2^2 = 2 - 2 cos', () => {
  const a = unit([3, -1, 2, 5]);
  const b = unit([-2, 4, 1, 1]);
  assert.ok(Math.abs(l2(a, b) ** 2 - (2 - 2 * dot(a, b))) < 1e-12);
});

test('a vector of length 0 does not give NaN', () => {
  const { rows } = score(QUERY, [{ id: 'Z', v: [0, 0] }]);
  assert.equal(rows[0].cos, 0);
  assert.deepEqual(unit([0, 0]), [0, 0]);
});
