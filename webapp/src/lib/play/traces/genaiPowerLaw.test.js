import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, constructedPoints, fitLogLog, fitWithFloor, localExponents, realPoints } from './genaiPowerLaw.js';

// The expected values were produced by running the lesson's own fit_loglog and fit_with_floor in Python (lesson 03 of track 04: Program 2 with random.Random(0).gauss(0, noise)
// and the Section 5 step 3 table) with the same settings, and by the lesson's printed outputs where it prints them.
const r = (x, k) => Number(x.toFixed(k));
const rows = (out, key) => out.targets.map((t) => r(t[key], 3));

test('Program 2 as printed: seven measured losses, plain fit 56.04 * N^-0.179, floor fit 1.59 + 239.0 * N^-0.318, and the five predictions beyond 1e8', () => {
  const pts = constructedPoints();
  assert.deepEqual(pts.map((p) => r(p.loss, 3)), [7.835, 5.902, 4.493, 3.631, 2.97, 2.58, 2.287]);
  const out = analyse({ data: 'constructed', k: 7 });
  assert.deepEqual([r(out.plain.a, 2), r(out.plain.b, 3)], [56.04, 0.179]);
  assert.deepEqual([r(out.floored.e, 2), r(out.floored.a, 1), r(out.floored.b, 3)], [1.59, 239, 0.318]);
  assert.deepEqual(out.targets.map((t) => t.n), [1e8, 1e9, 1e10, 1e11, 1e12]);
  assert.deepEqual(rows(out, 'actual'), [2.285, 1.967, 1.822, 1.756, 1.726]);
  assert.deepEqual(rows(out, 'plain'), [2.084, 1.381, 0.915, 0.607, 0.402]);
  assert.deepEqual(rows(out, 'floored'), [2.267, 1.915, 1.746, 1.665, 1.626]);
});

test('fitting on fewer of the seven runs moves the plain exponent from 0.179 to 0.195, 0.211, 0.226, 0.241 (k = 6 to 3) and the floor fit stays near 0.32 to 0.33', () => {
  const ref = { 6: [0.195, 1.59, 0.323, [1.921, 1.226, 0.782, 0.499, 0.319], [2.251, 1.904, 1.739, 1.661, 1.624]], 5: [0.211, 1.59, 0.327, [1.766, 1.087, 0.669, 0.412, 0.254], [2.237, 1.895, 1.733, 1.657, 1.622]],
    4: [0.226, 1.59, 0.329, [1.614, 0.959, 0.57, 0.338, 0.201], [2.231, 1.891, 1.731, 1.656, 1.621]], 3: [0.241, 1.59, 0.333, [1.471, 0.844, 0.484, 0.278, 0.159], [2.217, 1.881, 1.725, 1.653, 1.619]] };
  for (const [k, [b, e, b2, plain, floored]] of Object.entries(ref)) {
    const out = analyse({ data: 'constructed', k: Number(k) });
    assert.equal(out.used, Number(k));
    assert.deepEqual([r(out.plain.b, 3), r(out.floored.e, 2), r(out.floored.b, 3)], [b, e, b2], `k = ${k}`);
    assert.deepEqual(rows(out, 'plain'), plain, `k = ${k}`);
    assert.deepEqual(rows(out, 'floored'), floored, `k = ${k}`);
  }
});

test('the lab change (noise 0.05 instead of 0.01): the losses move a little, the floor fit still lands at 1.59 and 0.318 on all seven runs, and at k = 5 the floor drops to 1.55', () => {
  assert.deepEqual(constructedPoints(0.05).map((p) => r(p.loss, 3)), [7.873, 5.847, 4.466, 3.646, 2.929, 2.577, 2.294]);
  const all = analyse({ data: 'constructed', noise: 0.05, k: 7 });
  assert.deepEqual([r(all.plain.b, 3), r(all.floored.e, 2), r(all.floored.b, 3)], [0.179, 1.59, 0.318]);
  assert.deepEqual(rows(all, 'floored'), [2.265, 1.915, 1.746, 1.665, 1.626]);
  const five = analyse({ data: 'constructed', noise: 0.05, k: 5 });
  assert.deepEqual([r(five.plain.b, 3), r(five.floored.e, 2), r(five.floored.b, 3)], [0.213, 1.55, 0.327]);
  assert.deepEqual(rows(five, 'floored'), [2.203, 1.858, 1.695, 1.618, 1.582]);
});

test('Section 5 step 3: six runs give exponent 0.120 for seed 0, seed 1 and the mean, with a floor of 0.00', () => {
  for (const which of ['seed0', 'seed1', 'mean']) {
    const out = analyse({ data: 'real', which, k: 6 });
    assert.equal(r(out.plain.b, 3), 0.12, which);
    assert.equal(out.floored.e, 0, which);
    assert.equal(r(out.floored.b, 3), 0.12, which);
  }
  assert.equal(r(analyse({ data: 'real', which: 'seed0', k: 6 }).plain.a, 3), 7.435);
  assert.equal(r(analyse({ data: 'real', which: 'seed1', k: 6 }).plain.a, 3), 7.528);
});

test('leave the largest out (the lesson\'s check): five runs predict the sixth as 1.638, error +0.088 against the measured 1.550, with and without a floor', () => {
  const out = analyse({ data: 'real', which: 'mean', k: 5 });
  const last = out.targets.at(-1);
  assert.equal(last.n, 396544);
  assert.equal(last.fitted, false);
  assert.equal(r(last.actual, 3), 1.55);
  assert.equal(r(last.plain, 3), 1.638);
  assert.equal(r(last.plainError, 3), 0.088);
  assert.equal(r(last.floored, 3), 1.638);
  assert.equal(r(last.flooredError, 3), 0.088);
  assert.deepEqual(out.targets.map((t) => t.fitted), [true, true, true, true, true, false]);
  assert.deepEqual(rows(out, 'plain'), [2.582, 2.222, 2.033, 1.909, 1.746, 1.638]);
});

test('the exponent drifts with the range: 0.066, 0.087, 0.111, 0.120 on the mean of the seeds fitted to the first 3, 4, 5, 6 runs', () => {
  assert.deepEqual([3, 4, 5, 6].map((k) => r(analyse({ data: 'real', which: 'mean', k }).plain.b, 3)), [0.066, 0.087, 0.111, 0.12]);
  assert.deepEqual([3, 4, 5].map((k) => r(analyse({ data: 'real', which: 'seed0', k }).plain.b, 3)), [0.062, 0.085, 0.111]);
  assert.deepEqual([3, 4, 5].map((k) => r(analyse({ data: 'real', which: 'seed1', k }).plain.b, 3)), [0.069, 0.088, 0.111]);
  assert.deepEqual(rows(analyse({ data: 'real', which: 'mean', k: 4 }), 'plain'), [2.518, 2.239, 2.089, 1.989, 1.855, 1.765]);
});

test('local exponents between neighbouring sizes (mean of the seeds): 0.046, 0.106, 0.176, 0.186, 0.118', () => {
  assert.deepEqual(localExponents(realPoints('mean')).map((x) => r(x.exponent, 3)), [0.046, 0.106, 0.176, 0.186, 0.118]);
  assert.deepEqual(localExponents(realPoints('mean')).map((x) => [x.from, x.to])[0], [6560, 25408]);
});

test('the fits are exact on exact data, and a floor can be found: L = 1.0 + 3 * N^-0.2 gives floor 1.00 and exponent 0.200 (a plain fit gives a smaller exponent)', () => {
  const pts = [1e3, 1e4, 1e5, 1e6, 1e7].map((n) => ({ n, loss: 1 + 3 * n ** -0.2 }));
  const f = fitWithFloor(pts);
  assert.equal(r(f.e, 2), 1);
  assert.equal(r(f.b, 3), 0.2);
  assert.equal(r(f.a, 3), 3);
  assert.ok(fitLogLog(pts).b < 0.2);
  assert.equal(r(fitLogLog([{ n: 10, loss: 100 }, { n: 100, loss: 10 }, { n: 1000, loss: 1 }]).b, 6), 1);
});

test('k is kept between 3 and the number of runs', () => {
  assert.equal(analyse({ data: 'real', k: 1 }).used, 3);
  assert.equal(analyse({ data: 'real', k: 99 }).used, 6);
  assert.equal(analyse({ data: 'constructed', k: 99 }).used, 7);
});
