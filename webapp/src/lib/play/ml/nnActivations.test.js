import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLAT, IDS, chain, cdf, curve, kind, regions, slope, value } from './nnActivations.js';

const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

// reference values from scipy / math in float64
const TABLE = [
  // z, [f, f'] for sigmoid, tanh, gelu, silu
  [-3, { sigmoid: [0.047425873178, 0.045176659731], tanh: [-0.995054753687, 0.009866037165], gelu: [-0.004049694095, -0.011945647204], silu: [-0.142277619533, -0.088104106015] }],
  [-1, { sigmoid: [0.26894142137, 0.196611933241], tanh: [-0.761594155956, 0.419974341614], gelu: [-0.158655253931, -0.083315470588], silu: [-0.26894142137, 0.072329488129] }],
  [0.5, { sigmoid: [0.622459331202, 0.235003712202], tanh: [0.46211715726, 0.786447732966], gelu: [0.345731230637, 0.867495124656], silu: [0.311229665601, 0.739961187303] }],
  [2, { sigmoid: [0.880797077978, 0.104993585404], tanh: [0.964027580076, 0.070650824853], gelu: [1.954499736104, 1.085231801078], silu: [1.761594155956, 1.090784248785] }]
];

test('every function and slope agrees with float64 reference values', () => {
  for (const [z, row] of TABLE) {
    for (const [id, [f, df]] of Object.entries(row)) {
      close(value(id, z), f);
      close(slope(id, z), df);
    }
  }
});

test('the slope is the derivative: a central difference agrees with the closed form', () => {
  const h = 1e-5;
  for (const id of IDS) {
    for (const z of [-4.2, -1.3, -0.4, 0.7, 2.5, 6]) {
      close((value(id, z + h) - value(id, z - h)) / (2 * h), slope(id, z), 1e-5);
    }
  }
});

test('the normal distribution function is symmetric and has the known values', () => {
  close(cdf(0), 0.5, 1e-9);
  close(cdf(1.96), 0.9750021048517795, 1e-7);
  close(cdf(-1.96) + cdf(1.96), 1, 1e-12);
});

test('the largest slope of the sigmoid is 0.25 at 0, and of tanh 1 at 0', () => {
  assert.equal(slope('sigmoid', 0), 0.25);
  assert.equal(slope('tanh', 0), 1);
  assert.ok(IDS.every((id) => id === 'relu' || id === 'leaky' || slope(id, 0) <= 1));
});

test('ReLU is dead below 0, live above, and leaky ReLU is flat but never dead', () => {
  assert.equal(kind('relu', -2), 'dead');
  assert.equal(kind('relu', 0), 'dead');
  assert.equal(kind('relu', 3), 'live');
  assert.equal(kind('leaky', -2), 'flat');
  assert.equal(kind('leaky', 2), 'live');
});

test('flat regions: sigmoid is flat beyond about 2.9, tanh beyond about 2.2, in both directions', () => {
  const sig = regions('sigmoid');
  assert.equal(sig.length, 2);
  close(sig[0].to, -2.89, 0.02);
  close(sig[1].from, 2.89, 0.02);
  assert.ok(sig.every((r) => !r.dead));
  const th = regions('tanh');
  close(th[0].to, -2.18, 0.02);
  close(th[1].from, 2.18, 0.02);
});

test('ReLU has one dead region, from the left edge to 0', () => {
  const r = regions('relu');
  assert.equal(r.length, 1);
  assert.ok(r[0].dead);
  assert.equal(r[0].from, -8);
  close(r[0].to, 0, 0.01);
});

test('GELU has a flat stretch around its minimum near -0.75 as well as the far left', () => {
  const r = regions('gelu');
  assert.equal(r.length, 2);
  close(r[0].to, -2.35, 0.02);
  assert.ok(r[1].from < -0.7 && r[1].to > -0.75 - 0.0001 && r[1].to < -0.5);
});

test('a slope multiplied over layers: 0.25 to the 10th for sigmoid at 0, 1 for tanh at 0', () => {
  assert.equal(chain('sigmoid', 0, 10), 0.25 ** 10);
  assert.equal(chain('tanh', 0, 10), 1);
  assert.equal(chain('relu', 1, 10), 1);
  assert.equal(chain('relu', -1, 10), 0);
  assert.ok(chain('sigmoid', 3, 10) < 1e-13);
});

test('the sampled curve has n + 1 points and matches value and slope', () => {
  const c = curve('gelu', -2, 2, 8);
  assert.equal(c.z.length, 9);
  assert.equal(c.z[0], -2);
  assert.equal(c.z[8], 2);
  assert.equal(c.f[4], value('gelu', 0));
  assert.equal(c.df[4], slope('gelu', 0));
});

test('the flat limit is the one the lesson states', () => {
  assert.equal(FLAT, 0.05);
});
