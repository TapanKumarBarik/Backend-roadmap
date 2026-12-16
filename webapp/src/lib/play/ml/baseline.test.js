import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, SWITCHES, aloneFails, costShare, evidence, failing, maskOf, outcome, passedCount } from './baseline.js';

test('six switches, eight checks, 64 measured runs', () => {
  assert.equal(SWITCHES.length, 6);
  assert.equal(CHECKS.length, 8);
  assert.equal(maskOf(new Set(SWITCHES)), 63);
  assert.equal(maskOf(new Set()), 0);
});

test('the reference pipeline is the one of the lesson: 8 of 8, reported 0.171, future 0.239, ECE 0.0281, cost 9,688 against 17,344 at 0.50', () => {
  const none = new Set();
  assert.equal(passedCount(none), 8);
  const o = outcome(none);
  assert.deepEqual([o.reported, o.future, o.ece, o.cost, o.cost50, o.nobody, o.threshold], [0.171, 0.239, 0.0281, 9688, 17344, 17550, 0.05]);
  assert.ok(Math.abs(costShare(none) - 9688 / 17550) < 1e-12);
});

test('what each mistake does alone, as the checker measured it', () => {
  assert.deepEqual(failing(new Set(['ticket'])), [0, 2, 5]);
  assert.deepEqual(failing(new Set(['dedup'])), [1]);
  assert.deepEqual(failing(new Set(['random'])), [3]);
  for (const quiet of ['forest', 'nocal', 'half']) assert.equal(aloneFails(quiet), 0, quiet);
  assert.ok(evidence(new Set(['ticket']), 0).includes('cancellation_ticket'));
  assert.equal(evidence(new Set(), 0), '');
});

test('the ticket column makes the estimate dishonest: reported 0.874 against 0.219 on future customers', () => {
  const o = outcome(new Set(['ticket']));
  assert.deepEqual([o.reported, o.future], [0.874, 0.219]);
});

test('all six together: 1 of 8, the notebook pipeline of the lesson (reported 0.862, future 0.159)', () => {
  const all = new Set(SWITCHES);
  assert.equal(passedCount(all), 1);
  const o = outcome(all);
  assert.deepEqual([o.reported, o.future, o.cost, o.nobody], [0.862, 0.159, 17550, 17550]);
});

test('threshold 0.5 alone passes the check, and costs 17,344 where the reference costs 9,688', () => {
  const o = outcome(new Set(['half']));
  assert.equal(passedCount(new Set(['half'])), 8);
  assert.equal(o.cost, 17344);
});
