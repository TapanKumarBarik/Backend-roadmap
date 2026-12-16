import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atThreshold, brier, calibrate, ece, fitIsotonic, fitPlatt, isotonicPredict, logLoss, reliability, sigmoid } from './calibration.js';
import { CALIBRATION_DATA as D } from './calibrationData.js';

const FIX = JSON.parse(readFileSync(new URL('./calibration.fixtures.json', import.meta.url), 'utf8'));
const close = (a, b, tol, note) => assert.ok(Math.abs(a - b) <= tol, `${note}: ${a} against ${b}`);

test('the data: four models, 146 calibration and 146 test patients, half of them positive', () => {
  assert.deepEqual(Object.keys(D.models), ['logistic', 'bayes', 'forest', 'boost']);
  assert.equal(D.labelsCal.length, 146);
  assert.equal(D.labelsTest.length, 146);
  for (const m of Object.values(D.models)) {
    assert.equal(m.cal.length, 146);
    assert.equal(m.test.length, 146);
  }
  assert.equal(D.labelsTest.reduce((a, b) => a + b, 0), 73);
});

test('Brier score, log loss and ECE equal scikit-learn and the lesson program on every model', () => {
  for (const c of FIX.cases.filter((x) => x.size === 146)) {
    const p = D.models[c.model].test;
    close(brier(p, D.labelsTest), c.brierTest, 1e-9, `${c.model} brier`);
    close(logLoss(p, D.labelsTest), c.logLossTest, 1e-9, `${c.model} log loss`);
    close(ece(p, D.labelsTest, 10), c.eceTest10, 1e-9, `${c.model} ece10`);
    close(ece(p, D.labelsTest, 5), c.eceTest5, 1e-9, `${c.model} ece5`);
  }
});

test('Platt scaling finds the same a and b as an unpenalised logistic fit, for every model and both calibration sizes', () => {
  for (const c of FIX.cases) {
    const { a, b } = fitPlatt(D.models[c.model].cal.slice(0, c.size), D.labelsCal.slice(0, c.size));
    close(a, c.plattA, 5e-3, `${c.model} ${c.size} a`);
    close(b, c.plattB, 5e-3, `${c.model} ${c.size} b`);
  }
});

test('the isotonic staircase equals scikit-learn at every calibration score (ties pooled first)', () => {
  for (const c of FIX.cases) {
    const sc = D.models[c.model].cal.slice(0, c.size);
    const steps = fitIsotonic(sc, D.labelsCal.slice(0, c.size));
    sc.forEach((v, i) => close(isotonicPredict(steps, v), c.isotonicAtCal[i], 1e-12, `${c.model} ${c.size} at ${v}`));
    for (let k = 1; k < steps.length; k++) assert.ok(steps[k].rate >= steps[k - 1].rate && steps[k].start > steps[k - 1].start);
  }
});

test('a calibrator keeps the order of the scores and Platt repairs naive Bayes', () => {
  const m = D.models.bayes;
  for (const method of ['platt', 'isotonic']) {
    const { p } = calibrate(method, m.cal, D.labelsCal, m.test);
    const order = m.test.map((_, i) => i).sort((i, j) => m.test[i] - m.test[j]);
    for (let k = 1; k < order.length; k++) assert.ok(p[order[k]] >= p[order[k - 1]] - 1e-12, `${method} order`);
  }
  const raw = ece(m.test, D.labelsTest, 10);
  const platt = ece(calibrate('platt', m.cal, D.labelsCal, m.test).p, D.labelsTest, 10);
  assert.ok(platt < raw / 2, `${platt} against ${raw}`);
  assert.deepEqual(calibrate('none', m.cal, D.labelsCal, m.test).p, m.test);
});

test('the reliability table: equal-width bins and equal-count bins both hold every case once', () => {
  const p = D.models.forest.test;
  for (const scheme of ['width', 'count']) {
    for (const bins of [3, 7, 10, 20]) {
      const t = reliability(p, D.labelsTest, bins, scheme);
      assert.equal(t.length, bins);
      assert.equal(t.reduce((a, c) => a + c.n, 0), 146);
      if (scheme === 'count') {
        const sizes = t.map((c) => c.n);
        assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${bins}: ${sizes}`);
      }
    }
  }
  const one = reliability([0.2, 0.9, 1], [0, 1, 1], 2, 'width');
  assert.deepEqual(one.map((c) => c.n), [1, 2]);
  close(one[1].mean, 0.95, 1e-12, 'a score of exactly 1 lands in the last bin');
});

test('the decision at a threshold counts the four outcomes', () => {
  const r = atThreshold([0.9, 0.8, 0.4, 0.3, 0.1], [1, 0, 1, 0, 0], 0.5);
  assert.deepEqual([r.tp, r.fp, r.fn, r.tn, r.called], [1, 1, 1, 2, 2]);
  close(r.accuracy, 0.6, 1e-12, 'accuracy');
  close(r.precision, 0.5, 1e-12, 'precision');
  close(r.recall, 0.5, 1e-12, 'recall');
  assert.equal(atThreshold([0.1], [1], 0.5).precision, null);
});

test('sigmoid and a perfect model', () => {
  assert.equal(sigmoid(0), 0.5);
  assert.equal(brier([1, 0], [1, 0]), 0);
  assert.ok(logLoss([1, 0], [1, 0]) < 1e-5);
});

test('the noise floor: repeatable, and a calibrated model measures about 0.05 to 0.07 on 146 patients at 10 bins', async () => {
  const { noiseFloor } = await import('./calibration.js');
  const p = calibrate('platt', D.models.bayes.cal, D.labelsCal, D.models.bayes.test).p;
  const a = noiseFloor(p, 10, 'width', 200, 1);
  assert.equal(a, noiseFloor(p, 10, 'width', 200, 1));
  assert.ok(a > 0.04 && a < 0.09, String(a));
  assert.ok(noiseFloor(p, 20, 'width', 200, 1) > noiseFloor(p, 5, 'width', 200, 1));
  assert.equal(noiseFloor([0, 1, 0, 1], 4, 'width', 10, 1), 0);
});
