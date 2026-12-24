import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSON, LESSON_WIDTHS, WIDTHS, lessonRun, measure, oneRow, saturation, spread } from './genaiDkScale.js';
import { pyRandom } from './genaiPyRandom.js';

// The expected numbers are what the program of lesson 06 (Section 4, parts 1 to 3) printed. The random numbers are CPython's: the first values below were printed by
// Python 3.13 for random.seed(0) and random.seed(12345678901), so a change in the generator shows here before it shows in a table.
const f = (x, k) => x.toFixed(k);

test('the generator gives CPython\'s numbers: random.seed(0) random(), gauss(), a seed longer than 32 bits, and the cached second gauss', () => {
  let r = pyRandom(0);
  assert.deepEqual([r.random(), r.random(), r.random()], [0.8444218515250481, 0.7579544029403025, 0.420571580830845]);
  r = pyRandom(0);
  assert.deepEqual([r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1)], [0.9417154046806644, -1.3965781047011498, -0.6797144480784211, 0.3705035674606598]);
  r = pyRandom(12345678901);
  assert.equal(r.random(), 0.9460118159397316);
  assert.equal(r.uint32(), 1408749075);
  r = pyRandom(7);
  let z;
  for (let i = 0; i < 1500; i += 1) z = r.gauss(0, 1);
  assert.equal(z, 0.7368694145315756);
});

test('part 1: the spread of q . k tracks sqrt(d_k) and the divided spread is about 1 (2.00 / 1.00, 3.83 / 0.96, 8.00 / 1.00, 16.34 / 1.02, 31.28 / 0.98)', () => {
  const run = lessonRun();
  const printed = [['2.00', '2.00', '1.00'], ['3.83', '4.00', '0.96'], ['8.00', '8.00', '1.00'], ['16.34', '16.00', '1.02'], ['31.28', '32.00', '0.98']];
  assert.deepEqual(LESSON_WIDTHS, [4, 16, 64, 256, 1024]);
  run.table1.forEach((row, i) => assert.deepEqual([f(row.std, 2), f(row.root, 2), f(row.stdScaled, 2)], printed[i], `d_k = ${row.d}`));
});

test('part 2: mean top weight 0.519 to 0.969 unscaled and about 0.36 scaled, and the share of queries with a top weight above 0.99 (0% 14% 37% 59% 81% unscaled, 0% scaled)', () => {
  const run = lessonRun();
  const printed = [['0.519', '0.338', '0%', '0%'], ['0.768', '0.380', '14%', '0%'], ['0.863', '0.365', '37%', '0%'], ['0.930', '0.350', '59%', '0%'], ['0.969', '0.362', '81%', '0%']];
  run.table2.forEach((row, i) => assert.deepEqual([f(row.meanTopU, 3), f(row.meanTopS, 3), `${(row.fracU * 100).toFixed(0)}%`, `${(row.fracS * 100).toFixed(0)}%`], printed[i], `d_k = ${row.d}`));
});

test('part 3 and Section 3: one row at d_k = 1024, scores 27.0 -41.2 -0.8 5.7 -45.8, slope 5.90e-10 unscaled and 0.18 scaled (weights 0.464 0.055 0.195 0.239 0.048)', () => {
  const { row } = lessonRun();
  assert.deepEqual(row.unscaled.scores.map((x) => Math.round(x * 10) / 10), [27.0, -41.2, -0.8, 5.7, -45.8]);
  assert.deepEqual(row.unscaled.weights.map((x) => Math.round(x * 10000) / 10000), [1, 0, 0, 0, 0]);
  assert.equal(row.unscaled.slope.toExponential(2), '5.90e-10');
  assert.deepEqual(row.scaled.scores.map((x) => Math.round(x * 10) / 10), [0.8, -1.3, -0, 0.2, -1.4]);
  assert.deepEqual(row.scaled.weights.map((x) => Math.round(x * 10000) / 10000), [0.4639, 0.055, 0.1946, 0.2388, 0.0477]);
  assert.equal(row.scaled.slope.toExponential(2), '1.82e-1');
  assert.ok(row.scaled.slope / row.unscaled.slope > 2.9e8 && row.scaled.slope / row.unscaled.slope < 3.2e8, 'about 3 x 10^8 times larger, as the lesson says');
});

test('the constants the piece shows are exactly what the lesson\'s program produces', () => {
  const run = lessonRun();
  assert.deepEqual(LESSON.table1, run.table1.map(({ d, std, stdScaled }) => ({ d, std, stdScaled })));
  assert.deepEqual(LESSON.table2, run.table2.map(({ d, meanTopU, meanTopS, fracU, fracS }) => ({ d, meanTopU, meanTopS, fracU, fracS })));
  assert.deepEqual(LESSON.row, { unscaled: run.row.unscaled, scaled: run.row.scaled });
});

test('measure() at a lesson width with seed 0 returns the lesson\'s run, and the same call twice returns the same object', () => {
  const m = measure(1024, 0);
  assert.equal(m.fromLesson, true);
  assert.equal(m.rowFromLesson, true);
  assert.equal(f(m.saturation.meanTopU, 3), '0.969');
  assert.equal(`${(m.saturation.fracU * 100).toFixed(0)}%`, '81%');
  assert.equal(measure(1024, 0), m);
  const m64 = measure(64, 0);
  assert.equal(m64.fromLesson, true);
  assert.equal(m64.rowFromLesson, false, 'the lesson prints a row only for d_k = 1024');
  assert.equal(f(m64.spread.std, 2), '8.00');
});

test('measure() at other widths runs the same experiment on a fresh stream: the same answer for the same seed, another for the next seed, and the same pattern', () => {
  assert.deepEqual(WIDTHS, [4, 8, 16, 32, 64, 128, 256, 512, 1024]);
  const a = measure(128, 0);
  const b = measure(128, 0);
  assert.equal(a, b);
  assert.equal(a.fromLesson, false);
  assert.notDeepEqual(measure(128, 1).spread.std, a.spread.std);
  assert.ok(Math.abs(a.spread.std - Math.sqrt(128)) < 0.08 * Math.sqrt(128), 'the spread of q . k is about sqrt(d_k)');
  assert.ok(a.spread.stdScaled > 0.9 && a.spread.stdScaled < 1.1);
  assert.ok(a.saturation.meanTopU > a.saturation.meanTopS);
  assert.equal(a.saturation.fracS, 0);
  assert.ok(a.saturation.fracU > 0.3, 'at 128 wide, a good share of unscaled rows is saturated');
});

test('a lesson width with another seed is not the lesson\'s run, and the unscaled share above 0.99 grows with the width', () => {
  const m = measure(1024, 1);
  assert.equal(m.fromLesson, false);
  const widths = [8, 32, 128, 512].map((d) => measure(d, 0).saturation.fracU);
  for (let i = 1; i < widths.length; i += 1) assert.ok(widths[i] > widths[i - 1], `${widths.join(', ')}`);
});

test('oneRow: weights sum to 1, the runner-up is the second-largest weight, and the slope is p (1 - p)', () => {
  const row = oneRow(pyRandom(3), 64);
  for (const v of [row.unscaled, row.scaled]) {
    assert.ok(Math.abs(v.weights.reduce((a, b) => a + b, 0) - 1) < 1e-12);
    const sorted = [...v.weights].sort((x, y) => y - x);
    assert.equal(v.weights[v.runner], sorted[1]);
    assert.equal(v.slope, sorted[1] * (1 - sorted[1]));
  }
});

test('spread() and saturation() take the sizes of the experiment as arguments (1000 pairs, 300 queries of 8 keys by default)', () => {
  const s = spread(pyRandom(5), 16, 200);
  assert.equal(s.d, 16);
  const t = saturation(pyRandom(5), 16, 50, 4);
  assert.equal(t.queries, 50);
  assert.equal(t.keys, 4);
  assert.equal(saturation(pyRandom(5), 16).queries, 300);
});
