import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADDENDS, digitsOf, sumCopies } from './summation.js';

test('adding 0.1 a million times one at a time in float32 gives the value NumPy gives (workflow of the lesson)', () => {
  const r = sumCopies('naive32', ADDENDS.tenth, 1_000_000);
  assert.equal(r.got, 100958.34375);
  assert.ok(Math.abs(r.error - 9.58e-3) < 5e-5);
});

test('pairwise and Kahan are far closer than one at a time, and float64 is exact to the shown digits', () => {
  const naive = sumCopies('naive32', ADDENDS.tenth, 1_000_000).error;
  const pair = sumCopies('pairwise32', ADDENDS.tenth, 1_000_000).error;
  const kahan = sumCopies('kahan32', ADDENDS.tenth, 1_000_000).error;
  assert.ok(pair < naive / 1e4);
  assert.ok(kahan <= pair);
  assert.ok(kahan < 1e-7, `Kahan error ${kahan}`);
  assert.ok(sumCopies('naive64', ADDENDS.tenth, 1_000_000).error < 1e-9);
});

test('a power of two has no representation error: every method is exact', () => {
  for (const method of ['naive32', 'pairwise32', 'kahan32', 'naive64']) assert.equal(sumCopies(method, ADDENDS.half, 1_000_000).error, 0);
});

test('digits are 16 for an exact sum and fall as the error grows', () => {
  assert.equal(digitsOf(0), 16);
  assert.equal(digitsOf(1e-3), 3);
  assert.equal(digitsOf(5), 0);
});
