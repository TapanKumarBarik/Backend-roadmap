import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { N, evaluate, foldSizes, makeFolds, overShuffles, rng, shuffle } from './cvFolds.js';
import { IRIS_Y } from './irisData.js';

// What scikit-learn 1.10 scored on the folds this lab makes (a program wrote them; see cvFolds.cases.json): KNeighborsClassifier(1), KNeighborsClassifier(5) and DummyClassifier.
const cases = JSON.parse(readFileSync(new URL('./cvFolds.cases.json', import.meta.url), 'utf8'));

test('the folds are a partition: every flower is tested exactly once, the sizes differ by at most one', () => {
  for (const split of ['file', 'shuffled', 'stratified']) {
    for (const k of [2, 3, 7, 10, 30]) {
      const folds = makeFolds(k, split, 3);
      assert.equal(folds.length, k);
      assert.deepEqual(folds.flat().sort((a, b) => a - b), Array.from({ length: N }, (_, i) => i));
      const sizes = folds.map((f) => f.length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${split} ${k}`);
    }
  }
  assert.deepEqual(foldSizes(150, 4), [38, 38, 37, 37]);
});

test('a stratified fold keeps the species mix, a file fold of the sorted data does not', () => {
  for (const f of makeFolds(5, 'stratified', 2)) assert.deepEqual([0, 1, 2].map((c) => f.filter((i) => IRIS_Y[i] === c).length), [10, 10, 10]);
  const first = makeFolds(3, 'file');
  assert.deepEqual([0, 1, 2].map((c) => first[0].filter((i) => IRIS_Y[i] === c).length), [50, 0, 0]);
});

test('a seed gives the same shuffle every time, and another seed another one', () => {
  assert.deepEqual(makeFolds(5, 'shuffled', 4), makeFolds(5, 'shuffled', 4));
  assert.notDeepEqual(makeFolds(5, 'shuffled', 4), makeFolds(5, 'shuffled', 5));
  assert.deepEqual(shuffle([1, 2, 3, 4, 5], 9).slice().sort(), [1, 2, 3, 4, 5]);
  const next = rng(1);
  for (let i = 0; i < 100; i++) assert.ok(next() >= 0 && next() < 1);
});

test('the folds equal the ones the fixture program made, for the shuffled generator too', () => {
  const c = cases.find((x) => x.folds);
  assert.ok(c);
  for (const x of cases.filter((y) => y.folds)) assert.deepEqual(makeFolds(x.k, x.split, x.seed), x.folds, `${x.split} ${x.seed}`);
});

test('the fold accuracies equal scikit-learn on every fixture (3 models, 3 splitters, k = 3, 5, 10, 30)', () => {
  assert.ok(cases.length >= 80);
  for (const c of cases) {
    const got = evaluate(c.model, c.k, c.split, c.seed).folds.map((f) => f.acc);
    assert.equal(got.length, c.accs.length);
    got.forEach((a, i) => assert.ok(Math.abs(a - c.accs[i]) < 1e-12, `${c.model} ${c.split} k=${c.k} seed=${c.seed} fold ${i}: ${a} against ${c.accs[i]}`));
  }
});

test('the story of the sorted file: 3 folds in file order score 0 for the nearest-flower rule, shuffling fixes it', () => {
  const sorted = evaluate('one', 3, 'file');
  assert.equal(sorted.mean, 0);
  assert.ok(evaluate('one', 3, 'shuffled', 0).mean > 0.9);
  assert.ok(Math.abs(evaluate('majority', 3, 'stratified', 0).mean - 1 / 3) < 0.02);
});

test('the summary: mean, spread of the folds and the usual bar', () => {
  const r = evaluate('five', 10, 'stratified', 1);
  const mean = r.folds.reduce((a, f) => a + f.acc, 0) / 10;
  assert.ok(Math.abs(r.mean - mean) < 1e-12);
  assert.ok(Math.abs(r.bar - (1.96 * r.spread) / Math.sqrt(10)) < 1e-12);
  assert.ok(r.low <= r.mean && r.mean <= r.high);
  const o = overShuffles('five', 5, 'shuffled', 10);
  assert.ok(o.spread > 0 && o.spread < 0.03);
});
