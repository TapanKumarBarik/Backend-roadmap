import test from 'node:test';
import assert from 'node:assert/strict';
import { DK, K, Q, TOKENS, V, attentionRow, weightMatrix } from './genaiAttention.js';

// The expected numbers were computed apart from this code, with numpy: S = Q @ K.T / 2, a row softmax, then W @ V.
const near = (a, b, eps = 5e-5) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

test('seven words, four columns, so the scores are divided by sqrt(4) = 2', () => {
  assert.equal(TOKENS.length, 7);
  assert.equal(DK, 4);
  assert.ok([Q, K, V].every((m) => m.length === 7));
});

test('"it" scores: q_it . k_mouse = 0*2 + 0*0 + 3*2 + (-3)*0 = 6, which is 3.0 after the division', () => {
  const row = attentionRow(5);
  const mouse = row.rows[4];
  assert.deepEqual(mouse.products, [0, 0, 6, 0]);
  assert.equal(mouse.dot, 6);
  assert.equal(mouse.score, 3);
  assert.deepEqual(row.rows.map((r) => r.score), [0, 1.5, 0, 0, 3, 1.5, 0]);
  assert.equal(row.rows[1].dot, 3, 'q_it . k_cat = 3*2 + (-3)*1 = 3');
});

test('"it" looks at "mouse" (0.6078), then "cat" and itself (0.1356 each); the other four words 0.0303 each', () => {
  const row = attentionRow(5);
  [0.0303, 0.1356, 0.0303, 0.0303, 0.6078, 0.1356, 0.0303].forEach((w, j) => near(row.rows[j].weight, w));
  assert.equal(row.best.token, 'mouse');
  near(row.total, 1 + 1 + 1 + 1 + 2 * Math.exp(1.5) + Math.exp(3), 1e-9); // 4 words at e^0, cat and it at e^1.5, mouse at e^3
  near(row.rows.reduce((s, r) => s + r.weight, 0), 1, 1e-12);
});

test('the weighted sum for "it" is [0.1356, 0.6078, 0.0605]: mostly "mouse" in the mouse column', () => {
  const row = attentionRow(5);
  [0.1356, 0.6078, 0.0605].forEach((v, c) => near(row.output[c], v));
  near(row.rows[4].contribution[1], 0.6078);
  near(row.rows[1].contribution[0], 0.1356);
});

test('every row of the weight matrix matches numpy, and every row sums to 1', () => {
  const expected = [
    [0.0125, 0.6852, 0.0125, 0.0125, 0.2521, 0.0125, 0.0125],
    [0.0221, 0.0221, 0.4447, 0.0221, 0.0221, 0.0221, 0.4447],
    [0.0221, 0.4447, 0.0221, 0.0221, 0.4447, 0.0221, 0.0221],
    [0.0308, 0.2275, 0.0308, 0.0308, 0.6185, 0.0308, 0.0308],
    [0.0221, 0.0221, 0.4447, 0.0221, 0.0221, 0.0221, 0.4447],
    [0.0303, 0.1356, 0.0303, 0.0303, 0.6078, 0.1356, 0.0303],
    [0.0245, 0.299, 0.0245, 0.0245, 0.4929, 0.11, 0.0245]
  ];
  const got = weightMatrix();
  got.forEach((row, i) => { near(row.reduce((a, b) => a + b, 0), 1, 1e-12); row.forEach((w, j) => near(w, expected[i][j])); });
});

test('"fled" gives 0.4929 to mouse, 0.299 to cat, 0.11 to it; "The" gives 0.6852 to cat', () => {
  const fled = attentionRow(6);
  near(fled.rows[4].weight, 0.4929);
  near(fled.rows[1].weight, 0.299);
  near(fled.rows[5].weight, 0.11);
  assert.equal(attentionRow(0).best.token, 'cat');
  [0.299, 0.4929, 0.0491].forEach((v, c) => near(fled.output[c], v));
});

test('the softmax guard (subtracting the biggest score) does not change a weight', () => {
  for (let i = 0; i < 7; i += 1) {
    const row = attentionRow(i);
    row.rows.forEach((r) => near(r.weight, r.exp / row.total, 1e-12));
  }
});
