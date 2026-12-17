import test from 'node:test';
import assert from 'node:assert/strict';
import { BEN, CELLS, DATA_RATE, MAL, matching, perPeople, posterior, single } from './bayesTests.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('the cells add up to the 212 malignant and 357 benign tumours', () => {
  const all = Object.values(CELLS);
  assert.equal(all.reduce((s, c) => s + c[0], 0), MAL);
  assert.equal(all.reduce((s, c) => s + c[1], 0), BEN);
});

test('test A alone: 193 of 212 malignant positive, 30 of 357 benign positive (the lesson table)', () => {
  const m = matching([1, null, null]);
  assert.deepEqual(m, { mal: 193, ben: 30 });
  near(single(0).sens, 0.910, 5e-4, 'sensitivity');
  near(single(0).spec, 0.916, 5e-4, 'specificity');
});

test('posterior of one positive A: 0.866 at the data rate, 0.0107 at 1 in 1,000, the same by counting and by the product', () => {
  const data = posterior([1, null, null], DATA_RATE);
  near(data.counted, 0.8655, 5e-4, 'counted at the data rate');
  near(data.product, data.counted, 1e-12, 'one test: both ways agree');
  near(posterior([1, null, null], 0.001).counted, 0.0107, 5e-5, 'at 0.001');
});

test('two positives: the product rule is 0.9824 and the count 0.9620 for A and B; 0.9488 and 0.9771 for A and C (the lesson)', () => {
  const ab = posterior([1, 1, null], DATA_RATE);
  near(ab.product, 0.9824, 5e-4, 'A and B, product');
  near(ab.counted, 0.9620, 5e-4, 'A and B, counted');
  assert.equal(ab.n, 184);
  const ac = posterior([1, null, 1], DATA_RATE);
  near(ac.product, 0.9488, 5e-4, 'A and C, product');
  near(ac.counted, 0.9771, 5e-4, 'A and C, counted');
});

test('a pattern no benign tumour had counts as certain, and a negative result lowers the posterior', () => {
  assert.equal(posterior([1, 1, 1], 0.01).counted, 1);
  assert.ok(posterior([0, null, null], 0.05).counted < 0.05);
});

test('per 10,000 people at 1 percent: about 91 caught and 832 false alarms for a positive A', () => {
  const p = perPeople([1, null, null], 0.01);
  near(p.sick, 91.0, 0.5, 'sick');
  near(p.healthy, 831.9, 0.5, 'healthy');
});
