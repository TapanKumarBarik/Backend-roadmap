import test from 'node:test';
import assert from 'node:assert/strict';
import { computeOptimal, contextFit, cosine, greedyTokens, guessBreakEven, guessValue, integrations, loraSize, nearest, softmax, weightsGb } from './math.js';

test('softmax sums to 1 and a lower temperature sharpens it', () => {
  const sharp = softmax([2, 1, 0], 0.5);
  const flat = softmax([2, 1, 0], 2);
  assert.ok(Math.abs(sharp.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.ok(sharp[0] > flat[0]);
  assert.ok(flat[2] > sharp[2]);
  assert.deepEqual(softmax([5, 5]).map((x) => +x.toFixed(6)), [0.5, 0.5]);
});

test('softmax does not overflow on large logits', () => {
  const p = softmax([1000, 999, 0], 1);
  assert.ok(p.every((x) => Number.isFinite(x)));
  assert.ok(p[0] > p[1] && p[1] > p[2]);
});

test('greedy tokens take the longest piece first and keep unknown characters', () => {
  const vocab = ['un', 'believ', 'able', 'believe', ' '];
  assert.deepEqual(greedyTokens('unbelievable', vocab).map((t) => t.text), ['un', 'believ', 'able']);
  assert.deepEqual(greedyTokens('believe', vocab).map((t) => t.text), ['believe']);
  assert.deepEqual(greedyTokens('un able', vocab).map((t) => t.text), ['un', ' ', 'able']);
  assert.equal(greedyTokens('zz', vocab).every((t) => !t.known), true);
  assert.deepEqual(greedyTokens('', vocab), []);
});

test('cosine and nearest', () => {
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([1, 0], [-1, 0]), -1);
  assert.equal(cosine([0, 0], [1, 1]), 0);
  const points = [{ id: 'a', v: [1, 0] }, { id: 'b', v: [0.9, 0.1] }, { id: 'c', v: [0, 1] }];
  assert.deepEqual(nearest([1, 0], points, 2, 'a').map((p) => p.id), ['b', 'c']);
});

test('LoRA: a 10 x 10 table is 100 numbers or 20 as two strips', () => {
  assert.deepEqual(loraSize(10, 1), { full: 100, lora: 20, share: 0.2 });
  const big = loraSize(4096, 8);
  assert.equal(big.full, 16777216);
  assert.equal(big.lora, 65536);
});

test('a 70 billion parameter model in 16 bits is 140 GB, five copies 700 GB', () => {
  assert.equal(weightsGb(70e9, 2), 140);
  assert.equal(5 * weightsGb(70e9, 2), 700);
  assert.equal(weightsGb(175e9, 2), 350);
});

test('MCP: 10 apps and 20 tools are 200 connections by hand and 30 pieces with a standard', () => {
  assert.deepEqual(integrations(10, 20), { custom: 200, standard: 30 });
});

test('guessing: free with no penalty, worth it only above the break-even chance with one', () => {
  assert.equal(guessValue(0.2, 0), 0.2);
  assert.ok(guessValue(0, 0) === 0);
  assert.equal(guessBreakEven(0), 0);
  assert.equal(guessBreakEven(1), 0.5);
  assert.ok(Math.abs(guessValue(guessBreakEven(3), 3)) < 1e-12);
});

test('Chinchilla rule of thumb for a 70B model', () => {
  const c = computeOptimal(70e9);
  assert.equal(c.tokens, 1.4e12);
  assert.equal(c.flops, 6 * 70e9 * 1.4e12);
});

test('context fit', () => {
  const parts = [{ id: 'system', tokens: 500 }, { id: 'docs', tokens: 3000 }];
  assert.deepEqual(contextFit(parts, 4096), { total: 3500, fits: true, left: 596, over: 0 });
  assert.deepEqual(contextFit(parts, 3000), { total: 3500, fits: false, left: -500, over: 500 });
});
