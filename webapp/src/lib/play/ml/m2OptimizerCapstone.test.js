import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, REF, SWITCHES, aloneFails, passedCount, referenceOk, run } from './m2OptimizerCapstone.js';
import { MEASURED } from './m2OptimizerCapstoneOutcomes.js';

test('there are six mistakes, seven checks and 64 measured runs', () => {
  assert.equal(SWITCHES.length, 6);
  assert.equal(CHECKS.length, 7);
  assert.equal(MEASURED.length, 64);
});

test('the reference passes seven of seven and matches the lesson: accuracy 0.9720 and final loss 0.0377', () => {
  assert.equal(passedCount(new Set()), 7);
  assert.ok(referenceOk());
  assert.equal(REF.acc, 0.972);
  assert.ok(Math.abs(REF.loss - 0.0377) < 5e-5);
});

test('what each mistake does alone, as measured: the checks it fails', () => {
  assert.deepEqual(aloneFails('scale'), [1, 3, 4, 5]);
  assert.deepEqual(aloneFails('lr'), [4, 5]);
  assert.deepEqual(aloneFails('sign'), [0, 1, 3, 4, 5]);
  assert.deepEqual(aloneFails('sum'), [0]);
  assert.deepEqual(aloneFails('bias'), [2]);
  assert.deepEqual(aloneFails('sorted'), [6]);
});

test('every run has a loss curve of 13 points starting at ln 2, and any run with a mistake fails a check', () => {
  for (let mask = 0; mask < 64; mask++) {
    const on = new Set(SWITCHES.filter((_, i) => mask >> i & 1));
    const r = run(on);
    assert.equal(r.curve.length, 13);
    assert.ok(Math.abs(r.curve[0] - Math.log(2)) < 0.01 || mask & 1, `mask ${mask} starts at ${r.curve[0]}`);
    if (mask) assert.ok(r.fails.some(Boolean), `mask ${mask}`);
  }
});

test('the harmless-looking mistakes keep the reference accuracy, which is why the checks exist', () => {
  for (const name of ['sum', 'bias', 'sorted']) assert.equal(run(new Set([name])).acc, REF.acc);
});
