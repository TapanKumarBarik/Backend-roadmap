import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COSTS, N, NEG, POS, SHARES, atShare, cheapest, cost, counts, histogram } from './thresholdMetrics.js';

// What scikit-learn 1.10 gave for the same scores and labels (a program wrote them; see thresholdMetrics.cases.json): confusion_matrix, and precision, recall and F1 with sample
// weights that make the malignant tumours a chosen share of the people tested.
const cases = JSON.parse(readFileSync(new URL('./thresholdMetrics.cases.json', import.meta.url), 'utf8'));

test('the real tumours: 569, 212 malignant and 357 benign', () => {
  assert.equal(N, 569);
  assert.equal(POS, 212);
  assert.equal(NEG, 357);
  assert.ok(Math.abs(SHARES[0] - 212 / 569) < 1e-12);
});

test('the confusion counts equal scikit-learn at nine thresholds', () => {
  for (const c of cases) assert.deepEqual(counts(c.t), { tp: c.tp, fp: c.fp, fn: c.fn, tn: c.tn }, `threshold ${c.t}`);
});

test('at the real share the metrics are the counts; at another share precision, recall and F1 equal weighted scikit-learn', () => {
  for (const c of cases) {
    const real = atShare(c.t, SHARES[0], N);
    assert.ok(Math.abs(real.tp - c.tp) < 1e-9 && Math.abs(real.fp - c.fp) < 1e-9);
    for (const s of c.shares) {
      const a = atShare(c.t, s.share);
      assert.ok(Math.abs(a.precision - s.precision) < 1e-9, `precision ${c.t} ${s.share}: ${a.precision} against ${s.precision}`);
      assert.ok(Math.abs(a.recall - s.recall) < 1e-9, `recall ${c.t} ${s.share}`);
      assert.ok(Math.abs(a.f1 - s.f1) < 1e-9, `f1 ${c.t} ${s.share}`);
    }
  }
});

test('a lower threshold never lowers recall, and a rarer positive class never raises precision', () => {
  let last = 0;
  for (let step = 99; step >= 1; step--) {
    const r = atShare(step / 100, 0.1).recall;
    assert.ok(r >= last - 1e-12);
    last = r;
  }
  for (const t of [0.1, 0.3, 0.5, 0.9]) {
    for (let i = 1; i < SHARES.length; i++) assert.ok(atShare(t, SHARES[i]).precision <= atShare(t, SHARES[i - 1]).precision + 1e-12, `${t} ${i}`);
  }
});

test('the cheapest threshold has no cheaper neighbour, and a costlier miss lowers it', () => {
  for (const share of SHARES) {
    for (const miss of COSTS) {
      const b = cheapest(share, miss);
      for (let step = 1; step <= 99; step++) assert.ok(cost(step / 100, share, miss) >= b.cost - 1e-9);
    }
  }
  assert.ok(cheapest(SHARES[0], 50).threshold <= cheapest(SHARES[0], 1).threshold);
});

test('the histogram holds every tumour once', () => {
  const h = histogram(20);
  assert.equal(h.neg.reduce((a, b) => a + b, 0), NEG);
  assert.equal(h.pos.reduce((a, b) => a + b, 0), POS);
});
