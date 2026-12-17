import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APPROVE_ALL, CHECKS, REFUSE_ALL, SWITCHES, aloneFails, beatsRefuseAll, maskOf, passedCount, reference, run } from './m3CreditBaseline.js';
import { MEASURED } from './m3CreditBaselineOutcomes.js';

test('six mistakes, eight checks and 64 measured runs for each of two models', () => {
  assert.equal(SWITCHES.length, 6);
  assert.equal(CHECKS.length, 8);
  assert.equal(MEASURED.lr.length, 64);
  assert.equal(MEASURED.svm.length, 64);
});

test('the references pass eight of eight and match the lesson table: cost 0.540 and 0.560', () => {
  assert.equal(passedCount('lr', new Set()), 8);
  assert.equal(passedCount('svm', new Set()), 8);
  assert.ok(Math.abs(reference('lr').cost - 0.54) < 5e-4);
  assert.ok(Math.abs(reference('svm').cost - 0.56) < 5e-4);
  assert.ok(beatsRefuseAll('lr', new Set()));
});

test('each mistake alone fails the checks the lesson prints (1-based): leakscale 1, codes 3, noweights none, thr 4 6 7, accsel 5, leakcol 2', () => {
  const one = (m, n) => aloneFails(m, n).map((k) => k + 1);
  assert.deepEqual(['leakscale', 'codes', 'noweights', 'thr', 'accsel', 'leakcol'].map((n) => one('lr', n)), [[1], [3], [], [4, 6, 7], [5], [2]]);
  assert.deepEqual(['leakscale', 'codes', 'noweights', 'thr', 'accsel', 'leakcol'].map((n) => one('svm', n)), [[1], [3, 8], [], [4, 6, 7], [5, 7], [2, 8]]);
});

test('the default cut-off costs more than the reference and refuses fewer applicants', () => {
  const thr = run('lr', new Set(['thr']));
  assert.ok(thr.cost > reference('lr').cost * 1.05);
  assert.ok(thr.refused < reference('lr').refused);
  assert.ok(thr.acc > reference('lr').acc);
  assert.ok(REFUSE_ALL < APPROVE_ALL);
});

test('maskOf numbers the switches by their bit', () => {
  assert.equal(maskOf(new Set()), 0);
  assert.equal(maskOf(new Set(['leakscale'])), 1);
  assert.equal(maskOf(new Set(SWITCHES)), 63);
});
