import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOWERS, PRESETS, apply, det, extent, rank, singularValues, squareImage, verdict } from './m2MatrixMap.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const preset = (id) => PRESETS.find((p) => p.id === id).m;

test('the lesson matrix sends the three flowers where the lesson program does', () => {
  const m = preset('lesson');
  const out = FLOWERS.map((f) => apply(m, f.x));
  near(out[0][0], 1.6); near(out[0][1], 1.2);
  near(out[1][0], 6.1); near(out[1][1], 3.3);
  near(out[2][0], 8.5); near(out[2][1], 3.5);
});

test('the lesson matrix has determinant -2 and two singular values of the square root of 2 (the NumPy run)', () => {
  const m = preset('lesson');
  near(det(m), -2);
  const [s1, s2] = singularValues(m);
  near(s1, Math.SQRT2); near(s2, Math.SQRT2);
  assert.equal(rank(m), 2);
  assert.equal(verdict(m), 'flips');
});

test('a projection has determinant 0, rank 1 and one singular value of 0', () => {
  const m = preset('project');
  near(det(m), 0);
  assert.equal(rank(m), 1);
  near(singularValues(m)[1], 0, 1e-7);
  assert.equal(verdict(m), 'flat');
  const img = squareImage(m);
  near(img[2][0], 1); near(img[2][1], 1); // (1, 1) is already on the line
});

test('a rotation keeps lengths: both singular values are 1 and the determinant is 1', () => {
  const m = preset('rotate');
  near(det(m), 1);
  const [s1, s2] = singularValues(m);
  near(s1, 1); near(s2, 1);
  assert.equal(verdict(m), 'keeps');
});

test('a shear has determinant 1 but singular values that differ (product 1)', () => {
  const m = preset('shear');
  near(det(m), 1);
  const [s1, s2] = singularValues(m);
  near(s1 * s2, 1);
  assert.ok(s1 > 1 && s2 < 1);
});

test('the zero matrix has rank 0 and the picture still gets a positive extent', () => {
  const z = [[0, 0], [0, 0]];
  assert.equal(rank(z), 0);
  assert.equal(verdict(z), 'zero');
  assert.ok(extent(z) >= 2);
  assert.ok(extent(z, true) >= 6);
  assert.equal(extent(preset('lesson')), 2);
  assert.equal(extent(preset('lesson'), true), 9);
});
