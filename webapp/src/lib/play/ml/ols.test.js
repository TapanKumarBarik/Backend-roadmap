import test from 'node:test';
import assert from 'node:assert/strict';
import { ANSCOMBE, olsFit, pointsOf, rss } from './ols.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('the five-point example worked by hand in the lesson: slope 0.9, intercept 1.3, RSS 1.9, R2 0.81', () => {
  const pts = [[1, 2], [2, 3], [3, 5], [4, 4], [5, 6]].map(([x, y]) => ({ x, y }));
  const fit = olsFit(pts);
  near(fit.slope, 0.9, 1e-12, 'slope');
  near(fit.intercept, 1.3, 1e-12, 'intercept');
  near(fit.rss, 1.9, 1e-12, 'rss');
  near(fit.r2, 0.81, 1e-12, 'r2');
});

test("Anscombe's four sets all give y = 3.00 + 0.500x and R2 0.67, as published", () => {
  for (const name of Object.keys(ANSCOMBE)) {
    const fit = olsFit(pointsOf(name));
    near(fit.slope, 0.5, 0.002, `${name} slope`);
    near(fit.intercept, 3.0, 0.005, `${name} intercept`);
    near(fit.r2, 0.667, 0.002, `${name} R2`);
    near(fit.rss, 13.75, 0.04, `${name} RSS`);
  }
});

test('the residuals are orthogonal to the columns: they sum to zero and have no correlation with x', () => {
  for (const name of Object.keys(ANSCOMBE)) {
    const fit = olsFit(pointsOf(name));
    near(fit.sum, 0, 1e-9, `${name} sum of residuals`);
    near(fit.orth, 0, 1e-9, `${name} x times residuals`);
  }
});

test('no other line has a smaller residual sum of squares', () => {
  const pts = pointsOf('I');
  const fit = olsFit(pts);
  for (const ds of [-0.05, 0.05]) for (const di of [-0.3, 0.3]) assert.ok(rss(pts, fit.slope + ds, fit.intercept + di) > fit.rss);
});

test('with every x the same there is no slope to find, and the line is flat at the mean', () => {
  const fit = olsFit([{ x: 3, y: 1 }, { x: 3, y: 5 }]);
  assert.equal(fit.defined, false);
  assert.equal(fit.slope, 0);
  assert.equal(fit.intercept, 3);
  assert.equal(olsFit([]).defined, false);
});
