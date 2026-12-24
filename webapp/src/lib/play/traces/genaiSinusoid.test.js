import test from 'node:test';
import assert from 'node:assert/strict';
import { BASES, D_CHOICES, cell, dot, peRow, peTable, shiftTest, similarity, speed, wavelength, wavelengthFacts, wavelengths, worstGap } from './genaiSinusoid.js';

// The expected numbers are the ones lesson 10 of track 02 prints from its Section 4 program (the table at d_model = 8, the wavelengths at d_model = 512, the rotation check at
// d_model = 64, the dot products at d_model = 64 and 128).
const r3 = (x) => Math.round(x * 1000) / 1000;

test('Section 2 / part 1: the table for positions 0 to 7 at d_model = 8', () => {
  const printed = [
    [0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0],
    [0.841, 0.54, 0.1, 0.995, 0.01, 1.0, 0.001, 1.0],
    [0.909, -0.416, 0.199, 0.98, 0.02, 1.0, 0.002, 1.0],
    [0.141, -0.99, 0.296, 0.955, 0.03, 1.0, 0.003, 1.0],
    [-0.757, -0.654, 0.389, 0.921, 0.04, 0.999, 0.004, 1.0],
    [-0.959, 0.284, 0.479, 0.878, 0.05, 0.999, 0.005, 1.0],
    [-0.279, 0.96, 0.565, 0.825, 0.06, 0.998, 0.006, 1.0],
    [0.657, 0.754, 0.644, 0.765, 0.07, 0.998, 0.007, 1.0]
  ];
  const table = peTable(8, 8);
  printed.forEach((row, pos) => assert.deepEqual(table[pos].map(r3), row, `pos ${pos}`));
});

test('part 1: the wavelengths of the four pairs at d_model = 8 are 6.3, 62.8, 628.3 and 6,283.2, each ten times the one before', () => {
  assert.deepEqual(wavelengths(8).map((w) => Math.round(w * 10) / 10), [6.3, 62.8, 628.3, 6283.2]);
  assert.ok(Math.abs(speed(1, 8) - 0.1) < 1e-15, 'pair 1 has angle pos / 10');
});

test('part 2: at d_model = 512 there are 256 pairs, wavelength 6.28 for pair 0, 628.3 for pair 128 and 60,611 for pair 255', () => {
  const f = wavelengthFacts(512, 10000, 1000);
  assert.equal(f.pairs, 256);
  assert.equal(f.first.toFixed(2), '6.28');
  assert.equal(f.middle.index, 128);
  assert.equal(f.middle.value.toFixed(1), '628.3');
  assert.equal(f.last.index, 255);
  assert.equal(Math.round(f.last.value), 60611);
  assert.equal(Math.round(f.limit), 62832, 'the last pair does not quite reach 2 pi x 10000');
  assert.ok(f.last.value < f.limit);
  assert.equal(wavelength(0, 512).toFixed(2), '6.28');
});

test('part 3: the rotation check at d_model = 64, 100 positions x 20 offsets, agrees to about 1e-14 (the lesson prints 1.2e-14)', () => {
  const worst = worstGap(64, 10000, 100, 20);
  assert.ok(worst < 1e-13 && worst > 1e-16, `largest gap ${worst}`);
  assert.equal(worst.toExponential(1), '1.2e-14');
});

test('shiftTest: the row at pos + k is the row at pos turned pair by pair by k x speed; the angle depends only on k', () => {
  const a = shiftTest(7, 5, 64);
  const b = shiftTest(400, 5, 64);
  assert.ok(a.worst < 1e-13 && b.worst < 1e-12);
  a.pairs.forEach((p, i) => assert.equal(p.angle, b.pairs[i].angle, `angle of pair ${i}`));
  assert.equal(a.pairs.length, 32);
  assert.ok(Math.abs(a.pairs[0].angle - 5) < 1e-12, 'the fastest pair turns 1 radian per position');
});

test('part 4: PE(p) . PE(p + 5) is 23.503971 at d_model = 64 for p = 0, 3, 40 and 500', () => {
  for (const p of [0, 3, 40, 500]) assert.equal(dot(peRow(p, 64), peRow(p + 5, 64)).toFixed(6), '23.503971', `p = ${p}`);
  assert.equal(shiftTest(40, 5, 64).dotNow.toFixed(6), '23.503971');
  assert.equal(shiftTest(40, 5, 64).dotAtZero.toFixed(6), '23.503971');
});

test('part 4: the dot product over d_model / 2 at d_model = 128 falls from 1.000 to 0.970, 0.897, 0.759, 0.714, 0.620, 0.557, 0.477, 0.333, 0.321', () => {
  const ks = [0, 1, 2, 4, 8, 16, 32, 64, 128, 256];
  assert.deepEqual(ks.map((k) => r3(similarity(k, 128))), [1, 0.97, 0.897, 0.759, 0.714, 0.62, 0.557, 0.477, 0.333, 0.321]);
});

test('the heatmap cells are the table: dimension 2i is sin, 2i + 1 is cos', () => {
  for (const [pos, dim] of [[0, 0], [3, 0], [3, 1], [5, 5], [6, 7]]) {
    assert.equal(cell(pos, dim, 8, 10000), peRow(pos, 8)[dim], `pos ${pos} dim ${dim}`);
  }
  assert.equal(r3(cell(1, 0, 8, 10000)), 0.841);
});

test('a smaller base makes every wavelength shorter; the choices the sliders offer include the lesson d_model = 512 and base 10,000', () => {
  assert.ok(wavelength(255, 512, 100) < wavelength(255, 512, 10000));
  assert.ok(D_CHOICES.includes(512) && D_CHOICES.includes(8) && D_CHOICES.includes(64));
  assert.ok(BASES.includes(10000) && BASES.includes(500000));
});
