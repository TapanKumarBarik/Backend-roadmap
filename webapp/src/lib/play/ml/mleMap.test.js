import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, curves, map, mle, postMean, prior } from './mleMap.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('the cold flights: MLE 1.000, and with a Beta(2, 2) prior (strength 2, mean 0.5) the MAP is 0.833 and the posterior mean 0.750 (the lesson table)', () => {
  const { n, k } = PRESETS.cold;
  assert.equal(mle(n, k), 1);
  near(map(n, k, 2, 0.5), 0.8333, 5e-5, 'MAP');
  near(postMean(n, k, 2, 0.5), 0.75, 1e-12, 'mean');
});

test('stronger priors pull further: Beta(3,3), Beta(5,5), Beta(10,10) give 0.750, 0.667, 0.591', () => {
  const { n, k } = PRESETS.cold;
  near(map(n, k, 4, 0.5), 0.75, 1e-12, 'Beta(3,3)');
  near(map(n, k, 8, 0.5), 0.6667, 5e-5, 'Beta(5,5)');
  near(map(n, k, 18, 0.5), 0.5909, 5e-5, 'Beta(10,10)');
});

test('the warm flights: MLE 3/19 = 0.158, MAP with Beta(2,2) = 4/21 = 0.190', () => {
  const { n, k } = PRESETS.warm;
  near(mle(n, k), 0.1579, 5e-5, 'MLE');
  near(map(n, k, 2, 0.5), 0.1905, 5e-5, 'MAP');
});

test('strength 0 is a flat prior: the MAP is the MLE, and the posterior curve is the likelihood curve', () => {
  const { n, k } = PRESETS.all;
  near(map(n, k, 0, 0.5), mle(n, k), 1e-12, 'estimate');
  const c = curves(n, k, 0, 0.5);
  c.likelihood.forEach((v, i) => near(v, c.posterior[i], 1e-9, `curve ${i}`));
  assert.deepEqual(prior(0, 0.3), { a: 1, b: 1 });
});

test('every curve peaks at exactly 1 and the posterior peak sits at the MAP', () => {
  const { n, k } = PRESETS.cold;
  const c = curves(n, k, 6, 0.3);
  for (const name of ['likelihood', 'prior', 'posterior']) near(Math.max(...c[name]), 1, 1e-12, `${name} peak`);
  const at = c.ps[c.posterior.indexOf(1)];
  near(at, map(n, k, 6, 0.3), 1 / 200, 'posterior peak');
});

test('more data, smaller say: 10 of 10 and 60 of 60 at strength 2 give 0.917 and 0.984', () => {
  near(map(10, 10, 2, 0.5), 0.9167, 5e-5, '10 of 10');
  near(map(60, 60, 2, 0.5), 0.9839, 5e-5, '60 of 60');
  near(map(40, 40, 2, 0.5), 0.9762, 5e-5, '40 of 40');
});
