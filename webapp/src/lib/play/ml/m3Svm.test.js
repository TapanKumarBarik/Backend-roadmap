import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLOWERS, fitSvm, marginWidth, violations } from './m3Svm.js';

// The numbers of scikit-learn 1.10: SVC(kernel="linear", C=C, tol=1e-9) on the 100 versicolor and virginica flowers, petal length and width.
const close = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('the data are the 50 versicolor and 50 virginica flowers', () => {
  assert.equal(FLOWERS.length, 100);
  assert.equal(FLOWERS.filter((f) => f.y === 1).length, 50);
  assert.deepEqual(FLOWERS[0].x, [4.7, 1.4]);
});

for (const [C, w, b, sv, margin] of [[0.1, [1.1905, 0.9524], -7.4286, 50, 1.3119], [1, [2.1829, 2.2537], -14.4149, 24, 0.6374], [10, [2.7586, 4.8274], -21.2065, 15, 0.3597]]) {
  test(`C = ${C}: weights, bias, margin and ${sv} support vectors match scikit-learn`, () => {
    const fit = fitSvm(FLOWERS, C);
    close(fit.w[0], w[0], 2e-3);
    close(fit.w[1], w[1], 2e-3);
    close(fit.b, b, 1e-2);
    close(marginWidth(fit.w), margin, 2e-3);
    assert.equal(fit.support.length, sv);
  });
}

test('deleting a support vector moves the line to w = (2, 2), b = -13; deleting a row that is not one changes nothing', () => {
  const fit = fitSvm(FLOWERS, 1);
  const without = FLOWERS.filter((_, i) => i !== 0);
  const moved = fitSvm(without, 1);
  close(moved.w[0], 2, 2e-3);
  close(moved.w[1], 2, 2e-3);
  close(moved.b, -13, 1e-2);
  const nonSv = [...FLOWERS.keys()].find((i) => !fit.support.includes(i));
  const same = fitSvm(FLOWERS.filter((_, i) => i !== nonSv), 1);
  close(same.w[0], fit.w[0], 1e-6);
  close(same.w[1], fit.w[1], 1e-6);
});

test('violations: at C = 1 the street holds or misclassifies most of the 24 support vectors, and a few flowers are on the wrong side', () => {
  const v = violations(FLOWERS, fitSvm(FLOWERS, 1));
  assert.ok(v.inside <= 24 && v.inside >= 8, String(v.inside));
  assert.ok(v.wrong >= 3 && v.wrong <= 8, String(v.wrong));
});
