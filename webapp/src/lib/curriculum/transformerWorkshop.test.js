import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cacheCost, decoderRow, normalizePair, probabilities, riverAttention } from './transformerWorkshop.js';

test('the bank example agrees with the guide and Python reference', () => {
  const result = riverAttention(2, 10, true);
  assert.deepEqual(result.scores, [0, 2, 1]);
  assert.equal(result.output.toFixed(5), '6.65241');
  assert.deepEqual(riverAttention(2, 5, true).weights, result.weights);
  assert.equal(riverAttention(2, 5, true).output, result.output / 2);
  assert.ok(riverAttention(2, 10, false).weights[1] > result.weights[1]);
});

test('a masked future cannot alter the visible distribution', () => {
  assert.deepEqual(decoderRow(18, true), decoderRow(-3, true));
  assert.equal(decoderRow(18, true)[2], 0);
  assert.ok(decoderRow(18, false)[2] > .999);
  assert.throws(() => probabilities([-Infinity]), RangeError);
  assert.deepEqual(probabilities([1000, 1000]), [.5, .5]);
});

test('equal features stay finite and doubling the sequence doubles KV storage', () => {
  assert.deepEqual(normalizePair(3, 3).row, [0, 0]);
  assert.equal(cacheCost(1024, 6, 8).bytes, 12 * 1024 ** 2);
  assert.equal(cacheCost(2048, 6, 8).bytes, 24 * 1024 ** 2);
});
