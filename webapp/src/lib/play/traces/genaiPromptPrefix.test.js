import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK, PRINTED_POSITIONS, QUERIES, blockKeys, changeAt, cost, promptTokens, requests, summary } from './genaiPromptPrefix.js';

// Expected values are what lesson 00 printed for Program 1 (run again with python for this test): the two layout lines and the seven positions.

test('volatile first: 408 tokens, nothing cached, $0.000816 (made-up price)', () => {
  const s = summary('volatile');
  assert.equal(s.total, 408);
  assert.equal(s.cached, 0);
  assert.equal(s.share.toFixed(1), '0.0');
  assert.equal(s.cost.toFixed(6), '0.000816');
});

test('static first: 408 tokens, 288 cached (70.6%), $0.000298', () => {
  const s = summary('static');
  assert.equal(s.total, 408);
  assert.equal(s.cached, 288);
  assert.equal(s.share.toFixed(1), '70.6');
  assert.equal(s.cost.toFixed(6), '0.000298');
});

test('static first, request by request: a miss for the first, then all six policy blocks reused three times', () => {
  const rows = requests('static');
  assert.deepEqual(rows.map((r) => r.hit), [0, 6, 6, 6]);
  assert.deepEqual(rows.map((r) => r.cached), [0, 96, 192, 288]);
  assert.deepEqual(rows.map((r) => r.blocks), [6, 6, 6, 6]);
  assert.deepEqual(rows.map((r) => r.tokens), [102, 102, 102, 102]);
  assert.ok(rows.every((r) => r.tail === 6), 'six tokens are left over after six full blocks: they are never reused');
});

test('volatile first: the timestamp is in block 0, so no request ever reuses a block', () => {
  const rows = requests('volatile');
  assert.deepEqual(rows.map((r) => r.hit), [0, 0, 0, 0]);
  assert.equal(rows[0].tsBlock, 0);
});

test('the seven positions of the second half: 0, 0, 1, 2, 3, 5 and 5 blocks of 6 (0, 0, 16, 32, 48, 80, 80 tokens)', () => {
  const expected = [0, 0, 1, 2, 3, 5, 5];
  PRINTED_POSITIONS.forEach((pos, i) => {
    const r = changeAt(pos);
    assert.equal(r.hit, expected[i], `position ${pos}`);
    assert.equal(r.blocks, 6);
    assert.equal(r.tokens, expected[i] * BLOCK);
  });
});

test('a change at position p keeps floor(p / 16) blocks, for every position of the 96', () => {
  for (let pos = 0; pos < 96; pos += 1) assert.equal(changeAt(pos).hit, Math.floor(pos / BLOCK), `position ${pos}`);
});

test('a block key covers everything before the block: one token changed early changes every later key', () => {
  const a = blockKeys(promptTokens('static', QUERIES[0]));
  const b = blockKeys(promptTokens('volatile', QUERIES[0]));
  assert.equal(a.length, 6);
  assert.equal(b.length, 6);
  assert.ok(b.every((k, i) => k !== a[i]));
});

test('the cost: no reuse is every token at the full price', () => {
  assert.equal(cost(1000000, 0), 2);
  assert.equal(cost(1000000, 1000000), 0.2);
});
