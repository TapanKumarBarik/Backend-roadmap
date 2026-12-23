import test from 'node:test';
import assert from 'node:assert/strict';
import { CORPORA, encodeWord, fewestTokens, mergesOf, train, vocabAfter } from './genaiBpe.js';

// The expected values were produced by running the lesson's own Python (lesson 03 of track 01: its Section 5 program and lab Steps 1 to 4; lesson 08 Step 2) and pasting
// what it printed. The lesson's text says the same numbers.

const log = (tie, n) => train(CORPORA.walkthrough.words, { tie, maxMerges: n }).steps.map((s) => [s.pair, s.count, s.tied]);

test('lab Step 1, tie-break "first seen": es, est, est_, lo, low, ne with counts 9, 9, 9, 7, 7, 6 and 3, 2, 1, 2, 1, 3 pairs tied', () => {
  assert.deepEqual(log('first', 6), [[['e', 's'], 9, 3], [['es', 't'], 9, 2], [['est', '_'], 9, 1], [['l', 'o'], 7, 2], [['lo', 'w'], 7, 1], [['n', 'e'], 6, 3]]);
});

test('lab Step 1, "smallest" diverges at rank 6 (e + w) and "largest" starts with t + _ (the lesson\'s answer box)', () => {
  assert.deepEqual(log('smallest', 6).map((r) => r[0].join('+')), ['e+s', 'es+t', 'est+_', 'l+o', 'lo+w', 'e+w']);
  assert.deepEqual(log('largest', 6), [[['t', '_'], 9, 3], [['s', 't_'], 9, 2], [['e', 'st_'], 9, 1], [['o', 'w'], 7, 2], [['l', 'ow'], 7, 1], [['w', 'est_'], 6, 3]]);
});

test('Section 2 walkthrough: the starting corpus is 4 x 5 + 6 x 2 + 7 x 6 + 7 x 3 = 95 symbols with the end markers, and the first merge removes one symbol per occurrence', () => {
  const run = train(CORPORA.walkthrough.words, { tie: 'first' });
  // l o w _ (4) x5, l o w e r _ (6) x2, n e w e s t _ (7) x6, w i d e s t _ (7) x3
  assert.equal(run.initial.tokens, 4 * 5 + 6 * 2 + 7 * 6 + 7 * 3);
  assert.deepEqual(run.base, ['_', 'd', 'e', 'i', 'l', 'n', 'o', 'r', 's', 't', 'w']);
  assert.equal(run.steps[0].table[0].count, 9);
  assert.equal(run.steps[0].tokens, run.initial.tokens - 9, 'merging es removes one symbol for each of its 9 occurrences');
});

test('lab Step 2: replaying six rules on lowest, newest and lowly gives low+est_, ne+w+est_ and low+l+y+_ with the rules that fired', () => {
  const merges = mergesOf(train(CORPORA.walkthrough.words, { tie: 'first', maxMerges: 6 }).steps);
  const lowest = encodeWord('lowest', merges);
  assert.deepEqual(lowest.trace.map((t) => [t.rank, t.tokens]), [[1, ['l', 'o', 'w', 'es', 't', '_']], [2, ['l', 'o', 'w', 'est', '_']], [3, ['l', 'o', 'w', 'est_']], [4, ['lo', 'w', 'est_']], [5, ['low', 'est_']]]);
  assert.deepEqual(encodeWord('newest', merges).trace.map((t) => t.rank), [1, 2, 3, 6]);
  assert.deepEqual(encodeWord('newest', merges).tokens, ['ne', 'w', 'est_']);
  assert.deepEqual(encodeWord('lowly', merges).tokens, ['low', 'l', 'y', '_']);
  assert.deepEqual(encodeWord('lowly', merges).trace.map((t) => t.rank), [4, 5]);
});

test('lab Step 3: the 102-word paragraph is 534 tokens, then 436, 392, 328, 253, 177, 137 after 5, 10, 20, 40, 80, 120 merges (tie by the larger pair); 155 merges end at 102 tokens and 181 entries', () => {
  const run = train(CORPORA.paragraph.words, { tie: 'largest' });
  assert.equal(run.initial.tokens, 534);
  const at = (k) => run.steps[k - 1];
  assert.deepEqual([5, 10, 20, 40, 80, 120].map((k) => at(k).tokens), [436, 392, 328, 253, 177, 137]);
  assert.deepEqual([5, 10, 20, 40, 80, 120].map((k) => at(k).token), ['d_', 'ke', 'a_', 'om', 'umbers_', 'oc']);
  assert.equal(run.steps.length, 155);
  assert.equal(run.steps.at(-1).tokens, 102);
  assert.equal(run.base.length + run.steps.length, 181);
  assert.equal(CORPORA.paragraph.words.length, 52);
  assert.equal(CORPORA.paragraph.words.reduce((s, w) => s + w[1], 0), 102);
  assert.deepEqual(run.steps.slice(0, 10).map((s) => s.token), ['e_', 's_', 'th', 'the_', 'd_', 'er', 't_', 'in', 'to', 'ke']);
  assert.deepEqual(run.steps.slice(-3).map((s) => s.pair), [['b', 'ut_'], ['b', 'ecome_'], ['a', 'gain_']]);
});

test('lab Step 4: with merges b+b then a+b, abbb is a, bb, b (3 tokens) although 2 would do; abb and abc are already shortest', () => {
  const run = train(CORPORA.greedy.words, { tie: 'first', endMarker: '', maxMerges: 2 });
  assert.deepEqual(mergesOf(run.steps), [['b', 'b'], ['a', 'b']]);
  const vocab = vocabAfter(run.base, run.steps, 2);
  const merges = mergesOf(run.steps);
  assert.deepEqual([encodeWord('abbb', merges, '').tokens, fewestTokens('abbb', vocab)], [['a', 'bb', 'b'], 2]);
  assert.deepEqual([encodeWord('abb', merges, '').tokens, fewestTokens('abb', vocab)], [['a', 'bb'], 2]);
  assert.deepEqual([encodeWord('abc', merges, '').tokens, fewestTokens('abc', vocab)], [['ab', 'c'], 2]);
});

test('Section 5 program: nine merges (es, est, est_, lo, low, wi, wid, widest_, low_) from the eight-word list; lowest is low+est_, and in reverse order lo, w, es, t, _', () => {
  const run = train(CORPORA.section5.words, { tie: 'first', maxMerges: 9, minCount: 2 });
  assert.deepEqual(run.steps.map((s) => s.token), ['es', 'est', 'est_', 'lo', 'low', 'wi', 'wid', 'widest_', 'low_']);
  assert.equal(run.base.length + run.steps.length, 20, '11 base symbols and 9 merges: the 20-entry limit of the lesson');
  const merges = mergesOf(run.steps);
  const reversed = [...merges].reverse();
  assert.deepEqual(encodeWord('lowest', merges).tokens, ['low', 'est_']);
  assert.deepEqual(encodeWord('lowest', reversed).tokens, ['lo', 'w', 'es', 't', '_']);
  assert.deepEqual(encodeWord('widest', merges).tokens, ['widest_']);
  assert.deepEqual(encodeWord('widest', reversed).tokens, ['wi', 'd', 'es', 't', '_']);
  assert.deepEqual(encodeWord('newer', merges).tokens, ['n', 'e', 'w', 'e', 'r', '_'], 'no rule for ne or new was learned');
  assert.equal(encodeWord('lowest', reversed).tokens.join(''), 'lowest_', 'the round trip does not notice the wrong order');
  // the same training stops there because the best pair is then seen once (the lesson: best_count < 2)
  assert.equal(train(CORPORA.section5.words, { tie: 'first', minCount: 2 }).steps.length > 9, true);
});

test('the table of pair counts before a merge lists the winner first and sorts the rest by count', () => {
  const run = train(CORPORA.walkthrough.words, { tie: 'first' });
  const table = run.steps[0].table;
  assert.deepEqual(table.slice(0, 3).map((r) => r.pair.join('+')), ['e+s', 's+t', 't+_']);
  assert.ok(table.every((r, i) => i === 0 || table[i - 1].count >= r.count));
  assert.equal(run.steps[0].pairs, 14, 'fourteen different adjacent pairs at the start');
});
