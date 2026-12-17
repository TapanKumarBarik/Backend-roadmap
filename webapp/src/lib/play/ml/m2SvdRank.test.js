import test from 'node:test';
import assert from 'node:assert/strict';
import { DIGITS, FULL, energy, measuredError, reconstruct, relativeError, stored } from './m2SvdRank.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('there is one image per digit, 8 by 8, with 8 singular values in falling order', () => {
  assert.equal(DIGITS.length, 10);
  DIGITS.forEach((d, i) => {
    assert.equal(d.digit, i);
    assert.equal(d.image.length, 8);
    assert.equal(d.s.length, 8);
    for (let j = 1; j < 8; j++) assert.ok(d.s[j - 1] >= d.s[j]);
  });
});

test('the lesson program for the first 8: energy and relative error at k = 1, 2, 3, 5', () => {
  const eight = DIGITS[8];
  near(energy(eight, 1), 0.8288, 5e-5);
  near(relativeError(eight, 1), 0.4138, 5e-5);
  near(relativeError(eight, 2), 0.2121, 5e-5);
  near(relativeError(eight, 3), 0.1298, 5e-5);
  near(relativeError(eight, 5), 0.0276, 5e-5);
  near(energy(eight, 8), 1, 1e-12);
});

test('the formula for the error equals the measured error of the rebuilt image (Eckart-Young)', () => {
  for (const d of DIGITS) for (let k = 1; k <= 8; k++) near(measuredError(d, k), relativeError(d, k), 1e-4);
});

test('with all 8 terms the image comes back', () => {
  const d = DIGITS[3];
  const back = reconstruct(d, 8);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) near(back[r][c], d.image[r][c], 1e-3);
});

test('a rank-k copy stores 17k numbers, fewer than 64 only for k up to 3', () => {
  assert.equal(stored(1), 17);
  assert.equal(FULL, 64);
  assert.ok(stored(3) < FULL);
  assert.ok(stored(4) > FULL);
});
