import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, encode, experiments, merge, train, windows } from './tokenWorkshop.js';

const run = name => experiments.find(item => item.name === name).run;

test('weighted BPE counts, tie order and non-overlapping merges', () => {
  assert.deepEqual(train(0).pairs, [['b a', 9], ['a n', 9], ['n k', 6], ['n d', 3], ['k s', 2]]);
  assert.deepEqual(train(4).rules, [['b', 'a'], ['ba', 'n'], ['ban', 'k'], ['ban', 'd']]);
  assert.deepEqual(merge([... 'aaa'], ['a', 'a']), ['aa', 'a']);
  assert.equal(run('Priority')(true).answer, 'a · bc');
  assert.equal(run('Three methods')(.025).answer, 'Unigram tie');
});

test('token addresses and decoding agree with the Python example', () => {
  assert.deepEqual(encode('banks').ids, [8, 5]);
  assert.deepEqual(encode('bands').ids, [9, 5]);
  assert.deepEqual(encode('banana').ids, [7, 1, 2, 1]);
  for (const word of ['bank', 'band', 'banks', 'bands', 'banana', 'bankbank']) {
    for (let round = 0; round <= 4; round++) assert.equal(encode(word, round).decoded, word);
  }
  assert.equal(encode('duck'), null);
  assert.equal(encode(''), null);
  assert.match(run('Unicode')(true, false).answer, /6 bytes/);
  assert.match(run('Unicode')(true, true).answer, /5 bytes/);
});

test('the query can see only valid context and pooling ignores padding', () => {
  assert.equal(run('Context')('bank', false, false).answer, 'Clue blocked');
  assert.equal(run('Context')('question', false, false).answer, 'Clue available');
  assert.equal(run('Context')('bank', true, false).answer, 'Clue available');
  assert.equal(run('Pooling')(5, true).answer, 'Mean · [3, 2]');
  assert.equal(run('Pooling')(1, false).answer, 'Mean · [5, 4.3333]');
  assert.deepEqual(windows(2), { ranges: ['1–6', '5–10', '9–12'], count: 16 });
  assert.equal(windows(5).count, 42);
  assert.throws(() => windows(6), RangeError);
});

test('magnitude can reverse a ranking and a zero vector has no direction', () => {
  assert.equal(compare([3, 4], [4, 3], false), 24);
  assert.equal(compare([3, 4], [4, 3], true), .96);
  assert.equal(compare([3, 4], [0, 0], true), null);
  assert.equal(run('Vectors')(10, false).answer, 'Cash desk wins');
  assert.equal(run('Vectors')(10, true).answer, 'River wins');
  assert.equal(run('Vectors')(8, false).answer, 'Tie');
  assert.equal(run('Migration')(true, true).answer, 'River wins');
  assert.equal(run('Migration')(true, false).answer, 'Branch wins');
});
