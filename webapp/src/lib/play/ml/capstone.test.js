import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, SWITCHES, aloneFails, evidence, passedCount, results } from './capstone.js';
import { MEASURED } from './capstoneOutcomes.js';

test('there are seven mistakes, eight checks and 128 measured runs', () => {
  assert.equal(SWITCHES.length, 7);
  assert.equal(CHECKS.length, 8);
  assert.equal(MEASURED.length, 128);
});

test('with no mistakes the reference cleaner passes 8 of 8, and with all seven it passes 1 of 8', () => {
  assert.equal(passedCount(new Set()), 8);
  assert.equal(passedCount(new Set(SWITCHES)), 1);
});

test('what some mistakes do alone: ids as numbers fails one check, dropping the top 1% fails four', () => {
  assert.deepEqual(aloneFails('zip'), [2]);
  assert.deepEqual(aloneFails('outliers'), [1, 3, 6, 7]);
  assert.deepEqual(aloneFails('dedup'), [1, 3, 7]);
});

test('the failing checks of any combination are exactly the union of what each mistake fails alone, in all 128 runs', () => {
  for (let mask = 0; mask < 128; mask++) {
    const on = new Set(SWITCHES.filter((_, i) => mask >> i & 1));
    const union = new Set([...on].flatMap((name) => aloneFails(name)));
    const failed = new Set(results(on).flatMap((r, k) => (r.ok ? [] : [k])));
    assert.deepEqual([...failed].sort(), [...union].sort(), `mask ${mask}`);
  }
});

test('a failing check has evidence from the first mistake that causes it', () => {
  const e = evidence(new Set(['text', 'zip']), 2);
  assert.equal(e.switch, 'zip');
  assert.match(e.text, /zip dtype/);
  assert.equal(evidence(new Set(), 2), null);
});
