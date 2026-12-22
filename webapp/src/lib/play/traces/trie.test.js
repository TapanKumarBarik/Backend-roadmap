import test from 'node:test';
import assert from 'node:assert/strict';
import { bitTrace, numbers, wordTrace } from './trie.js';

test('distinguish a full word, shared prefix and missing link', () => {
  assert.deepEqual(wordTrace('car').map((s) => s.count), [3, 3, 3, 2]);
  assert.equal(wordTrace('ca').at(-1).terminal, false);
  assert.equal(wordTrace('car').at(-1).terminal, true);
  assert.equal(wordTrace('cart').at(-1).terminal, true);
  assert.equal(wordTrace('cap').at(-1).count, 0);
});

test('each four-bit path maximizes XOR among the stored partners', () => {
  for (let x = 0; x < 16; x++) {
    const steps = bitTrace(x);
    assert.equal(steps.length, 5);
    const { score, prefix } = steps.at(-1);
    assert.equal(score, Math.max(...numbers.map((y) => x ^ y)));
    assert.equal(x ^ parseInt(prefix, 2), score);
  }
});
