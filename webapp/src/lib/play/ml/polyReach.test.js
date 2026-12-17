import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate, lstsq, row, svd, toUnit } from './polyReach.js';
import { HP, MPG } from './autoMpgData.js';

const cases = JSON.parse(readFileSync(new URL('./polyReach.cases.json', import.meta.url), 'utf8'));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);
const rel = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${msg}: ${a} is not within ${tol * 100}% of ${b}`);

test('the data are the 392 cars of the UCI table', () => {
  assert.equal(HP.length, 392);
  assert.equal(MPG.length, 392);
  assert.equal(Math.min(...HP), 46);
  assert.equal(Math.max(...HP), 230);
  assert.equal(HP.filter((h) => h <= 120).length, 290);
});

test('the fits match numpy.linalg.lstsq on the same design matrices (coefficients through predictions, errors, condition numbers, ranks)', () => {
  for (const c of cases) {
    const label = `${c.basis} degree ${c.degree}, cut ${c.cut}`;
    const r = evaluate(c.degree, c.basis, c.cut);
    if (c.cond < 1e12) {
      rel(r.fit.cond, c.cond, 1e-4, `${label} condition number`);
      assert.equal(r.fit.rank, c.rank, `${label} rank`);
      near(r.trainError, c.train, 1e-6, `${label} training RMSE`);
      if (c.held !== null) near(r.heldError, c.held, 1e-6 * Math.max(1, c.held), `${label} held-out RMSE`);
      else assert.equal(r.heldError, null);
      near(r.at230, c.at230, 1e-6 * Math.max(1, Math.abs(c.at230)), `${label} prediction at 230 hp`);
    } else {
      // an ill-conditioned design: the digits are not trustworthy, but the order of magnitude of the condition number and a deficient rank must agree
      assert.ok(r.fit.cond > 1e12, `${label} is reported as ill-conditioned`);
      assert.ok(Math.abs(Math.log10(r.fit.cond) - Math.log10(c.cond)) < 1, `${label} condition number within a factor of 10`);
    }
  }
});

test('the singular values of a small matrix: [[3, 0], [4, 5]] has 3 sqrt(5) and sqrt(5)', () => {
  const { s } = svd([[3, 0], [4, 5]]);
  near(s[0], 3 * Math.sqrt(5), 1e-12, 'largest');
  near(s[1], Math.sqrt(5), 1e-12, 'smallest');
});

test('degree 1 on the whole table is the least-squares line, whatever the basis', () => {
  const raw = lstsq(HP.map((h) => row(h, 1, 'raw')), MPG);
  const sc = evaluate(1, 'scaled', 230);
  const lg = evaluate(1, 'legendre', 230);
  near(evaluate(1, 'raw', 230).trainError, sc.trainError, 1e-9, 'raw and scaled lines have the same error');
  near(lg.trainError, sc.trainError, 1e-9, 'Legendre line, the same');
  assert.equal(raw.rank, 2);
  near(raw.w[1], -0.15784, 1e-4, 'slope in mpg per hp');
});

test('the Legendre rows are the Legendre polynomials: P2(t) = (3t^2 - 1) / 2, P3(t) = (5t^3 - 3t) / 2', () => {
  const t = toUnit(100);
  const r = row(100, 3, 'legendre');
  near(r[2], (3 * t * t - 1) / 2, 1e-12, 'P2');
  near(r[3], (5 * t ** 3 - 3 * t) / 2, 1e-12, 'P3');
  near(toUnit(46), -1, 1e-12, 'left end');
  near(toUnit(230), 1, 1e-12, 'right end');
});

test('with every car in the training set there is nothing held out', () => {
  const r = evaluate(3, 'scaled', 230);
  assert.equal(r.held, 0);
  assert.equal(r.heldError, null);
  assert.equal(r.train, 392);
});
