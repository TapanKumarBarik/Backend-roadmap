import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXED, QUERY, angleDegrees, cosine, fromPolar, measures, ranking } from './m2NormCosine.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('a vector twice as long in the same direction has cosine 1 and distance equal to the query length', () => {
  const m = measures(QUERY, FIXED[0].v);
  near(m.cosine, 1);
  near(m.angle, 0, 1e-6);
  near(m.l2, 5);
  near(m.l1, 7);
  near(m.linf, 4);
  near(m.dot, 50);
});

test('the lesson example: Euclidean distance picks B and cosine picks A', () => {
  const candidates = [...FIXED, { id: 'C', v: [-3, 1] }];
  assert.equal(ranking(QUERY, candidates, 'euclid')[0], 'B');
  assert.equal(ranking(QUERY, candidates, 'cosine')[0], 'A');
  assert.equal(ranking(QUERY, candidates, 'dot')[0], 'A');
});

test('scaling a candidate never changes its cosine but changes its distance', () => {
  const v = [1.5, 2];
  const big = [v[0] * 10, v[1] * 10];
  near(cosine(QUERY, v), cosine(QUERY, big));
  assert.ok(measures(QUERY, big).l2 > measures(QUERY, v).l2);
});

test('for unit vectors the squared distance is 2 minus 2 cosine', () => {
  const a = fromPolar(20, 1);
  const b = fromPolar(110, 1);
  near(measures(a, b).l2 ** 2, 2 - 2 * cosine(a, b));
  near(angleDegrees(a, b), 90, 1e-9);
});

test('the zero vector scores cosine 0 instead of NaN', () => {
  assert.equal(cosine(QUERY, [0, 0]), 0);
  assert.equal(Number.isNaN(measures(QUERY, [0, 0]).cosine), false);
});

test('the three norms keep their order: Linf is at most L2 is at most L1', () => {
  const m = measures([0, 0], [3, -4]);
  assert.ok(m.linf <= m.l2 && m.l2 <= m.l1);
  near(m.l2, 5);
});
