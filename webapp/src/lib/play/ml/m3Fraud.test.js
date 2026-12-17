import { test } from 'node:test';
import assert from 'node:assert/strict';
import { N_FRAUD, N_LEGIT, SAMPLE_RATE, bestThreshold, counts, equivalentWeight, firstFlagged, logit, outcome, prob, weightedProbability } from './m3Fraud.js';

// The counts come from the lesson's Workflow 3: plain logistic regression, 56,962 test transactions, 99 frauds.
test('the scores are the 99 frauds and 56,863 legitimate transactions of the test split', () => {
  assert.equal(N_FRAUD, 99);
  assert.equal(N_LEGIT, 56863);
  assert.ok(Math.abs(SAMPLE_RATE - 0.001738) < 1e-6);
});

test('flagged counts at logit thresholds -6, -4, -3, -2, -1, 0 and 2 match the scikit-learn run', () => {
  const expected = { '-6': [86, 1307], '-4': [81, 54], '-3': [79, 24], '-2': [74, 16], '-1': [66, 9], 0: [57, 6], 2: [46, 5] };
  for (const [t, [tp, fp]] of Object.entries(expected)) {
    const got = counts(+t);
    assert.equal(got.tp, tp, `tp at ${t}`);
    assert.equal(got.fp, fp, `fp at ${t}`);
  }
});

test('a probability threshold of 0.5 is a logit of 0 and flags 63 transactions, 57 of them fraud', () => {
  assert.equal(firstFlagged(logit(0.5)), 48);
  const o = outcome(logit(0.5), SAMPLE_RATE, 24);
  assert.ok(Math.abs(o.hit + o.alarm - 1e5 * 63 / 56962) < 1e-6);
  assert.ok(Math.abs(o.recall - 57 / 99) < 1e-12);
  assert.ok(Math.abs(o.precision - 57 / 63) < 1e-12);
  assert.ok(Math.abs(prob(0) - 0.5) < 1e-12);
});

test('the best threshold at the test fraud rate is -4 for a cost ratio of 24, and -2 for a ratio of 1', () => {
  const a = bestThreshold(SAMPLE_RATE, 24);
  assert.equal(a.t, -4);
  assert.ok(Math.abs(a.cost - 853.2003792) < 1e-4, String(a.cost));
  assert.equal(bestThreshold(SAMPLE_RATE, 1).t, -2);
});

test('with 5% fraud the best threshold for a cost ratio of 24 drops to -6, and with 1% fraud and a ratio of 100 it is also -6', () => {
  const a = bestThreshold(0.05, 24);
  assert.equal(a.t, -6);
  assert.ok(Math.abs(a.cost - 17941.1573) < 1e-3, String(a.cost));
  assert.equal(bestThreshold(0.01, 100).t, -6);
});

test('weights: a real 0.01 is reported as 0.5025 at weight 100 and 0.8538 at weight 578.3, and the threshold 0.1 is the weight 9', () => {
  assert.ok(Math.abs(weightedProbability(0.01, 100) - 0.5025) < 1e-4);
  assert.ok(Math.abs(weightedProbability(0.01, 578.3) - 0.8538) < 1e-4);
  assert.ok(Math.abs(equivalentWeight(0.1) - 9) < 1e-12);
  assert.ok(Math.abs(equivalentWeight(0.5) - 1) < 1e-12);
});
