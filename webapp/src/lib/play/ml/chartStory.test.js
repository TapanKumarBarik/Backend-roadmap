import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PETALS, baselineStory, emptyInside, histogram, peaks, verdict } from './chartStory.js';

test('150 flowers, and every bin width counts all of them', () => {
  assert.equal(PETALS.length, 150);
  for (const w of [1, 2, 5, 10, 20, 30]) assert.equal(histogram(PETALS, w).reduce((a, b) => a + b, 0), 150);
});

test('the lesson program: bins of 2 cm hide the gap, 1 cm and 0.5 cm show it, 0.1 cm is mostly noise', () => {
  assert.equal(histogram(PETALS, 20).length, 3);
  assert.equal(emptyInside(histogram(PETALS, 20)), 0);
  assert.equal(peaks(histogram(PETALS, 20)), 1);
  assert.equal(emptyInside(histogram(PETALS, 10)), 1);
  assert.equal(emptyInside(histogram(PETALS, 5)), 2);
  assert.equal(peaks(histogram(PETALS, 5)), 2);
  assert.equal(emptyInside(histogram(PETALS, 2)), 5);
  assert.equal(peaks(histogram(PETALS, 2)), 6);
  assert.equal(emptyInside(histogram(PETALS, 1)), 17);
  assert.equal(peaks(histogram(PETALS, 1)), 13);
  assert.deepEqual(histogram(PETALS, 5), [24, 26, 0, 0, 3, 8, 18, 25, 18, 17, 7, 4]);
});

test('verdicts', () => {
  assert.equal(verdict(histogram(PETALS, 20)), 'one');
  assert.equal(verdict(histogram(PETALS, 5)), 'two');
  assert.equal(verdict(histogram(PETALS, 1)), 'noise');
});

test('the lesson program: an axis starting at 145 makes a 4.5% difference look 2.65 times, 37 times too big', () => {
  const zero = baselineStory(0);
  assert.equal(zero.seen.toFixed(2), '1.04');
  assert.equal(zero.lie.toFixed(1), '1.0');
  assert.equal(baselineStory(100).seen.toFixed(2), '1.14');
  assert.equal(baselineStory(100).lie.toFixed(1), '3.0');
  assert.equal(baselineStory(145).seen.toFixed(2), '2.65');
  assert.equal(baselineStory(145).lie.toFixed(1), '37.1');
});
