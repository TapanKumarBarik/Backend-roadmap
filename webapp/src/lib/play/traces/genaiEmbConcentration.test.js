import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL_DIMS, N, SIZES, predictedSpread, simulate, volume } from './genaiEmbConcentration.js';
import { pyFixed, pySum } from './genaiEmbMath.js';

// Expected values are what lesson 04 printed for the first program of Section 4 (the volume table, the six rows of random points, the 5-degrees-of-freedom line) and the figures of Section 3.

test('the volume table: ball / cube as a power of ten and the outer 1% shell, seven rows', () => {
  const got = BALL_DIMS.map((d) => { const v = volume(d); return [d, `10^${v.log10Ball.toFixed(1)}`, `${v.shell.toFixed(4)}%`]; });
  assert.deepEqual(got, [[2, '10^-0.1', '1.9900%'], [3, '10^-0.3', '2.9701%'], [5, '10^-0.8', '4.9010%'], [10, '10^-2.6', '9.5618%'], [20, '10^-7.6', '18.2093%'], [50, '10^-27.8', '39.4994%'], [384, '10^-376.7', '97.8918%']]);
});

test('Section 3: the ball fills pi/4 = 0.785 of the square, pi/6 = 0.524 of the cube, 0.1645 at 5, 2.49e-3 at 10 and 2.46e-8 at 20', () => {
  const share = (d) => 10 ** volume(d).log10Ball;
  assert.equal(share(2).toFixed(3), '0.785');
  assert.equal(share(3).toFixed(3), '0.524');
  assert.equal(share(5).toFixed(4), '0.1645');
  assert.equal((share(10) * 1e3).toFixed(2), '2.49');
  assert.equal((share(20) * 1e8).toFixed(2), '2.46');
});

test('Section 3: the shell is 1.99 percent at d = 2, 9.56 at 10, 39.5 at 50 and 97.9 at 384', () => {
  assert.deepEqual([2, 10, 50, 384].map((d) => volume(d).shell.toFixed(2)), ['1.99', '9.56', '39.50', '97.89']);
});

test('the predicted relative spread 1/sqrt(2d): 0.5 at d = 2, 0.0625 at 128, 0.0221 at 1024', () => {
  assert.equal(predictedSpread(2), 0.5);
  assert.equal(predictedSpread(128), 0.0625);
  assert.equal(predictedSpread(1024).toFixed(4), '0.0221');
});

test('the six rows of random points: mean distance, std/mean, 1/sqrt(2d) and contrast, exactly as the program printed them', () => {
  const { rows } = simulate();
  assert.deepEqual(rows.map((r) => r.d), SIZES);
  const printed = [
    [2, '1.66', '0.509', '0.500', '37.53'],
    [8, '3.55', '0.228', '0.250', '2.86'],
    [32, '8.11', '0.106', '0.125', '0.86'],
    [128, '15.59', '0.053', '0.062', '0.31'],
    [512, '32.15', '0.027', '0.031', '0.14'],
    [1024, '45.26', '0.019', '0.022', '0.10']
  ];
  assert.deepEqual(rows.map((r) => [r.d, r.mean.toFixed(2), r.ratio.toFixed(3), pyFixed(predictedSpread(r.d), 3), r.contrast.toFixed(2)]), printed);
});

test('the 5-degrees-of-freedom sheet inside 512 numbers keeps a contrast of 4.17, against 0.14 for random points at 512', () => {
  const { rows, sheet } = simulate();
  assert.equal(sheet.contrast.toFixed(2), '4.17');
  assert.equal(rows[4].contrast.toFixed(2), '0.14');
});

test('Section 3: the measured spread at d = 2, 128 and 1024 is 0.509, 0.053 and 0.019, the contrast 37.5, 0.31 and 0.10', () => {
  const { rows } = simulate();
  assert.deepEqual([0, 3, 5].map((i) => rows[i].ratio.toFixed(3)), ['0.509', '0.053', '0.019']);
  assert.deepEqual([0, 3, 5].map((i) => rows[i].contrast.toFixed(2)), ['37.53', '0.31', '0.10']);
});

test('the distances kept for the picture are the first query\'s 120, and they stay inside three times their mean', () => {
  const { rows, sheet } = simulate();
  for (const r of [...rows, sheet]) {
    assert.equal(r.first.length, N);
    assert.ok(Math.max(...r.first) / r.firstMean < 3, `d = ${r.d}`);
  }
});

test('pySum adds like Python 3.12 and later: ten times 0.1 is exactly 1', () => {
  assert.equal(pySum(Array(10).fill(0.1)), 1);
  assert.equal(pySum([]), 0);
});

test('pyFixed rounds an exact tie to even as Python does and everything else as toFixed does', () => {
  assert.equal(pyFixed(0.0625, 3), '0.062');
  assert.equal(pyFixed(0.1875, 3), '0.188');
  assert.equal(pyFixed(0.5, 0), '0');
  assert.equal(pyFixed(1.5, 0), '2');
  assert.equal(pyFixed(0.15, 1), '0.1');
  assert.equal(pyFixed(-0.0625, 3), '-0.062');
  assert.equal(pyFixed(37.526, 2), '37.53');
  assert.equal(pyFixed(0, 3), '0.000');
});
