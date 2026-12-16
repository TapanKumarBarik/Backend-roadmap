import { test } from 'node:test';
import assert from 'node:assert/strict';
import { N, TRUTH, chances, draw, evaluate, handle, mean } from './missing.js';
import { BMI } from './diabetesData.js';

test('the real table: the mean, spread and correlation of bmi match pandas on load_diabetes(scaled=False)', () => {
  assert.equal(N, 442);
  assert.ok(Math.abs(TRUTH.mean - 26.375792) < 1e-6);
  assert.ok(Math.abs(TRUTH.sd - 4.418122) < 1e-6);
  assert.ok(Math.abs(TRUTH.corr - 0.58645) < 1e-5);
});

test('every mechanism blanks the same share on average, but not the same values', () => {
  for (const share of [0.1, 0.2, 0.4]) {
    for (const m of ['random', 'high', 'low']) assert.ok(Math.abs(mean(chances(m, share)) - share) < 0.01, `${m} ${share}`);
  }
  const blank = draw(7, 'high', 0.4);
  const blanked = BMI.filter((_, i) => blank[i]);
  assert.ok(mean(blanked) > mean(BMI.filter((_, i) => !blank[i])));
});

test('a draw can be repeated, and a new seed gives a new draw', () => {
  assert.deepEqual(draw(3, 'random', 0.2), draw(3, 'random', 0.2));
  assert.notDeepEqual(draw(3, 'random', 0.2), draw(4, 'random', 0.2));
});

test('filling with the mean keeps the mean of the answers and shrinks the spread', () => {
  const blank = draw(5, 'high', 0.3);
  const dropped = evaluate('drop', blank);
  const filled = evaluate('mean', blank);
  assert.ok(Math.abs(dropped.mean - filled.mean) < 1e-9);
  assert.ok(filled.sd < dropped.sd);
  assert.equal(filled.kept, 442);
  assert.equal(dropped.kept, 442 - blank.filter(Boolean).length);
});

test('with the highest values going blank the mean of the answers is too low, and no blank is left after a fill', () => {
  let low = 0;
  for (let seed = 0; seed < 100; seed++) if (evaluate('drop', draw(seed, 'high', 0.3)).mean < TRUTH.mean) low++;
  assert.ok(low > 95);
  for (const method of ['mean', 'median', 'regress']) assert.ok(handle(method, draw(1, 'high', 0.3)).every((v) => v !== null));
});
