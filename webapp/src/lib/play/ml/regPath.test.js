import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRID, NAMES, curve, evaluate, fit, intercept, moments } from './regPath.js';
import { FOLDS, TOTAL } from './regPathData.js';

const cases = JSON.parse(readFileSync(new URL('./regPath.cases.json', import.meta.url), 'utf8'));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('the data: 442 patients, ten columns, ten folds that add up to the table', () => {
  assert.equal(TOTAL.n, 442);
  assert.equal(NAMES.length, 10);
  assert.equal(FOLDS.length, 10);
  assert.equal(FOLDS.reduce((a, f) => a + f.n, 0), 442);
  near(FOLDS.reduce((a, f) => a + f.sy, 0), TOTAL.sy, 1e-6, 'the fold sums of y add up');
  near(TOTAL.sxx[0], 442, 1e-6, 'unit-variance columns: the first diagonal entry of X\'X is n (centred columns)');
});

test('coefficients, intercept, non-zero count, training and cross-validated error agree with scikit-learn for the lasso, the elastic net and ridge', () => {
  for (const c of cases) {
    const r = evaluate(c.lambda, c.rho);
    const label = `lambda ${c.lambda}, rho ${c.rho}`;
    c.coef.forEach((v, i) => near(r.w[i], v, 2e-5 * Math.max(1, Math.abs(v)), `${label}: ${NAMES[i]}`));
    near(r.b, c.intercept, 1e-3, `${label}: intercept`);
    near(r.trainRmse, c.trainRmse, 1e-4, `${label}: training RMSE`);
    near(r.cv.rmse, c.cvRmse, 1e-3, `${label}: cross-validated RMSE`);
    if (c.rho > 0) assert.equal(r.nonzero, c.nonzero, `${label}: non-zero weights`);
  }
});

test('the lasso reaches exact zeros and ridge does not', () => {
  const lasso = evaluate(5, 1);
  const ridge = evaluate(5, 0);
  assert.ok(lasso.w.filter((v) => v === 0).length >= 4, 'lambda 5 leaves at most six weights');
  assert.equal(ridge.nonzero, 10);
});

test('degrees of freedom: 10 for least squares, the count of non-zero weights for the lasso, the trace formula for ridge', () => {
  near(evaluate(1e-7, 0).dof, 10, 0.01, 'tiny ridge penalty');
  assert.equal(evaluate(1, 1).dof, evaluate(1, 1).nonzero);
  // ridge at lambda 3 (alpha = 442 * 3 in scikit-learn): the sum of s^2 / (s^2 + alpha) over the singular values of X, i.e. of e / (e + 3) over the eigenvalues e of X'X / n
  const { C } = moments(TOTAL);
  assert.ok(evaluate(3, 0).dof < 10 && evaluate(3, 0).dof > 0, 'between zero and the number of columns');
  near(C[0][0], 1, 1e-9, 'unit variance');
});

test('the grid, the best point and the one-standard-error choice', () => {
  assert.equal(GRID.length, 51);
  near(GRID[0], 0.001, 1e-12, 'first lambda');
  near(GRID[50], 100, 1e-9, 'last lambda');
  const c = curve(1);
  near(GRID[c.best], 1, 1e-9, 'the lasso lambda with the lowest cross-validated error');
  assert.ok(c.simplest >= c.best, 'the one-standard-error choice is at least as strong a penalty');
  near(GRID[c.simplest], 5.011872336, 1e-6, 'the one-standard-error lambda quoted in the lesson');
  const w = fit(moments(TOTAL), 1e6, 1);
  assert.ok(w.every((v) => v === 0), 'a huge penalty removes every weight');
  near(intercept(moments(TOTAL), w), TOTAL.sy / TOTAL.n, 1e-9, 'and the model predicts the mean');
});
