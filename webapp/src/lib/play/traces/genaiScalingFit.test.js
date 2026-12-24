import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, analyse, clampRange, draws, fitLoss, makeRuns, truth } from './genaiScalingFit.js';

// The expected numbers are what `predictable_scaling_toy.py` of lesson 09 (track 03, Section 2) printed when run: the five small losses, the true loss 1.6000 and the three fit rows.
// The other settings were produced by running the same program with another noise level and range of runs (its random.Random(7), random.gauss(0, noise), its fit and its floor search).
const r = (x, k) => Number(x.toFixed(k));

test('the lesson\'s setting: five losses 2.5058 2.3456 2.1962 2.0657 1.9473, the true loss of the big run 1.6000', () => {
  const runs = makeRuns(DEFAULTS);
  assert.deepEqual(runs.map((x) => r(x.loss, 4)), [2.5058, 2.3456, 2.1962, 2.0657, 1.9473]);
  assert.deepEqual(runs.map((x) => x.exponent), [-8, -7, -6, -5, -4]);
  assert.equal(r(truth, 4), 1.6);
});

test('the lesson\'s three fits: floor 0.874 a 0.705 b 0.046 prediction 1.5794 (-1.29%); 0.119 1.369 0.030 1.4880 (-7.00%); 0.000 1.508 0.027 1.5084 (-5.72%)', () => {
  const { fits } = analyse(DEFAULTS);
  const row = (f) => [r(f.floor, 3), r(f.a, 3), r(f.b, 3), r(f.prediction, 4), r(f.errorPct, 2)];
  assert.deepEqual(fits.map(row), [[0.874, 0.705, 0.046, 1.5794, -1.29], [0.119, 1.369, 0.03, 1.488, -7], [0, 1.508, 0.027, 1.5084, -5.72]]);
  assert.deepEqual(fits.map((f) => f.runs), [5, 3, 5]);
});

test('other settings agree with the lesson\'s program run with them (no noise, 1%, 3% at 1e-6 to 1e-2, 0.5% over eight decades, 0.2% at 1e-12 to 1e-6)', () => {
  const ref = [
    [{ noise: 0, low: -8, high: -4 }, [2.5071, 2.3432, 2.1972, 2.067, 1.9509], [[1.001, 0.599, 0.05, 1.6001, 0.01], [1.0, 0.6, 0.05, 1.5999, 0], [0, 1.513, 0.027, 1.5131, -5.43]]],
    [{ noise: 0.01, low: -8, high: -4 }, [2.5007, 2.3552, 2.1922, 2.0605, 1.9328], [[0.027, 1.464, 0.029, 1.4913, -6.79], [0, 1.48, 0.029, 1.4797, -7.52], [0, 1.49, 0.028, 1.4898, -6.89]]],
    [{ noise: 0.03, low: -6, high: -2 }, [2.1803, 2.0987, 1.9377, 1.8301, 1.7064], [[0, 1.512, 0.027, 1.5119, -5.51], [0, 1.541, 0.026, 1.5412, -3.68], [0, 1.512, 0.027, 1.5119, -5.51]]],
    [{ noise: 0.005, low: -10, high: -3 }, [2.8937, 2.6979, 2.5043, 2.3395, 2.1869, 2.0648, 1.9618, 1.8514], [[1.094, 0.524, 0.054, 1.6185, 1.16], [0, 1.406, 0.031, 1.4059, -12.13], [0, 1.51, 0.028, 1.5104, -5.6]]],
    [{ noise: 0.002, low: -12, high: -6 }, [3.3869, 3.1321, 2.8961, 2.6893, 2.5025, 2.3422, 2.202], [[1.064, 0.555, 0.052, 1.6185, 1.16], [0, 1.324, 0.034, 1.3238, -17.26], [0, 1.415, 0.031, 1.4149, -11.57]]]
  ];
  for (const [settings, losses, rows] of ref) {
    const out = analyse(settings);
    const label = JSON.stringify(settings);
    assert.deepEqual(out.runs.map((x) => r(x.loss, 4)), losses, label);
    out.fits.forEach((f, i) => assert.deepEqual([r(f.floor, 3), r(f.a, 3), r(f.b, 3), r(f.prediction, 4), r(Math.abs(f.errorPct) < 0.005 ? 0 : f.errorPct, 2)], rows[i], `${label} fit ${i}`));
  }
});

test('more noise and fewer runs make the prediction worse: the error of the all-runs fit grows from 0.01% with no noise to several percent at 1%', () => {
  assert.ok(Math.abs(analyse({ noise: 0, low: -8, high: -4 }).fits[0].errorPct) < 0.05);
  assert.ok(Math.abs(analyse({ noise: 0.01, low: -8, high: -4 }).fits[0].errorPct) > 5);
});

test('the curve of a fit at compute 1 is its prediction, and near the largest small run it is close to the measured loss', () => {
  const { fits } = analyse(DEFAULTS);
  assert.equal(fitLoss(fits[0], 1), fits[0].prediction);
  assert.ok(Math.abs(fitLoss(fits[0], 1e-4) - 1.9473) < 0.01);
});

test('the noise draws are CPython\'s random.Random(7).gauss: the same stream whatever the noise level, so a level only scales them', () => {
  const z = draws(5);
  assert.equal(z.length, 5);
  const a = makeRuns({ noise: 0.002, low: -8, high: -4 });
  const b = makeRuns({ noise: 0.004, low: -8, high: -4 });
  a.forEach((x, i) => assert.ok(Math.abs((b[i].loss / (1 + 0.004 * z[i])) - (x.loss / (1 + 0.002 * z[i]))) < 1e-12));
});

test('clampRange keeps at least three runs and the sliders\' limits', () => {
  assert.deepEqual(clampRange(-8, -4), { low: -8, high: -4 });
  assert.deepEqual(clampRange(-5, -6), { low: -8, high: -6 });
  assert.deepEqual(clampRange(-20, 9), { low: -12, high: -2 });
  assert.deepEqual(clampRange(-6, -6), { low: -8, high: -6 });
});
