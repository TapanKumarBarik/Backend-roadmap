import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, NS, RECORDED, betaMix, independenceFromAverage, maj, meanAccuracy, situations, twoKinds } from './genaiMaVote.js';
import { pyFixed } from './genaiPromptFormat.js';

// Expected values: Program 1 and Program 3 of lesson 09 and its worked example (copied from the lesson text).

const pct = (x, d = 1) => pyFixed(100 * x, d);
const row = (list, d = 1) => list.map((x) => pct(x, d));

test('Program 1 (a): every question q = 0.75, calls independent', () => {
  assert.deepEqual(row(NS.map((n) => maj(n, 0.75)), 2), ['75.00', '84.38', '89.65', '95.11']);
});

test('the worked example: three voters at 0.75 give 0.84375', () => {
  assert.equal(maj(3, 0.75), 0.84375);
});

test('Program 1 (c): the same average 0.75, questions that differ in difficulty (the lesson\'s table, one decimal)', () => {
  const s = Object.fromEntries(situations(NS).map((r) => [r.id, r]));
  assert.deepEqual(row(s.alike.values), ['75.0', '84.4', '89.6', '95.1']);
  assert.deepEqual(row(s.mild.values), ['75.0', '83.1', '87.4', '91.7']);
  assert.deepEqual(row(s.wide.values), ['75.0', '80.0', '82.1', '84.1']);
  assert.deepEqual(row(s.two.values), ['75.3', '73.1', '71.7', '70.6']);
  assert.equal(pyFixed(s.two.mean, 3), '0.753');
});

test('the worked example: 70 percent easy at 0.99 and 30 percent hard at 0.20 give 0.731 for a majority of three, worse than the 0.753 of one call', () => {
  assert.equal(pyFixed(twoKinds(3, 0.7, 0.99, 0.2), 3), '0.731');
  assert.equal(pyFixed(maj(3, 0.99), 4), '0.9997');
  assert.equal(pyFixed(maj(3, 0.2), 3), '0.104');
  assert.ok(twoKinds(3, 0.7, 0.99, 0.2) < meanAccuracy(0.7, 0.99, 0.2));
  assert.ok(twoKinds(9, 0.7, 0.99, 0.2) < twoKinds(1, 0.7, 0.99, 0.2), 'and it keeps falling as n grows');
});

test('a beta mix with one call is its mean accuracy', () => {
  assert.equal(pct(betaMix(1, 15, 5)), '75.0');
  assert.equal(pct(betaMix(1, 3, 1)), '75.0');
});

test('the defaults are the lesson\'s', () => {
  assert.deepEqual(DEFAULTS, { q: 0.75, share: 0.7, qEasy: 0.99, qHard: 0.2 });
  assert.deepEqual(NS, [1, 3, 5, 9]);
});

test('Program 3, recorded: the vote on real samples did not move; independence from the same average would have given 78.4, 83.7 and 90.1', () => {
  assert.deepEqual(NS.map((n) => pct(RECORDED.majority[n])), ['70.0', '69.9', '69.7', '70.0']);
  assert.deepEqual(row(independenceFromAverage(NS)), ['70.0', '78.4', '83.7', '90.1']);
  assert.deepEqual(RECORDED.split, { never: 7, some: 6, most: 2, always: 25 });
  assert.equal(Object.values(RECORDED.split).reduce((a, b) => a + b, 0), RECORDED.questions);
  assert.equal(RECORDED.split.never + RECORDED.split.always, 32, '32 of 40 questions had nothing for a vote to change');
  assert.deepEqual([RECORDED.passAt9, RECORDED.majorityOf9Right, RECORDED.phi], [33, 28, 0.85]);
});
