import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GDP, evaluate, randomSplit, testCount, timeSplit } from './splitStory.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('203 quarters, and a 25% test share is the last 51 as in the lesson program', () => {
  assert.equal(GDP.length, 203);
  assert.equal(testCount(203, 0.25), 51);
  assert.equal(testCount(203, 0.1), 21);
  assert.equal(testCount(203, 0.5), 102);
  assert.deepEqual(timeSplit(203, 51).test.slice(0, 2), [152, 153]);
});

test('the lesson program, last 25%: line R2 -1.667 (error 1733.5), nearest quarter -4.171 (2253.3)', () => {
  const line = evaluate('line', 'time', 0.25, 1);
  near(line.r2Test, -1.667, 0.0005);
  near(line.errorTest, 1733.5, 0.06);
  const nearest = evaluate('nearest', 'time', 0.25, 1);
  near(nearest.r2Test, -4.171, 0.0005);
  near(nearest.errorTest, 2253.3, 0.06);
  assert.equal(nearest.r2Train, 1);
  near(evaluate('five', 'time', 0.25, 1).r2Test, -4.9782, 0.0005);
});

test('other shares, checked against scikit-learn: 10% and 50%', () => {
  near(evaluate('nearest', 'time', 0.1, 1).r2Test, -5.5662, 0.0005);
  near(evaluate('line', 'time', 0.1, 1).r2Test, -16.1374, 0.0005);
  near(evaluate('line', 'time', 0.5, 1).r2Test, 0.1399, 0.0005);
});

test('a random split keeps every model good: line R2 above 0.9 for 20 shuffles, and the nearest quarter above 0.99', () => {
  for (let seed = 1; seed <= 20; seed++) {
    assert.ok(evaluate('line', 'random', 0.25, seed).r2Test > 0.9, `line, seed ${seed}`);
    assert.ok(evaluate('nearest', 'random', 0.25, seed).r2Test > 0.99, `nearest, seed ${seed}`);
  }
});

test('a random split has the right sizes, no overlap, and repeats for one seed', () => {
  const a = randomSplit(203, 51, 7);
  assert.equal(a.test.length, 51);
  assert.equal(a.train.length, 152);
  assert.equal(new Set([...a.train, ...a.test]).size, 203);
  assert.deepEqual(randomSplit(203, 51, 7), a);
  assert.notDeepEqual(randomSplit(203, 51, 8).test, a.test);
});
