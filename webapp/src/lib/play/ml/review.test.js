import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUTS, N, SCORERS, hitsAt, isHigh, pairShare, ranking, rmse, scores } from './review.js';

// The numbers of the lesson's program (scikit-learn 1.10, load_diabetes(scaled=False), test_size=0.25, random_state=0, Ridge(alpha=1.0)).
test('111 judged patients, 20 of them high at the cut 218, and 59 and 10 at the other two cuts', () => {
  assert.equal(N, 111);
  assert.deepEqual(CUTS, [139, 218, 268]);
  assert.deepEqual(CUTS.map((c) => isHigh(c).filter(Boolean).length), [59, 20, 10]);
});

test('the error of the four scorers is 70.5, 143.6, 56.5 and 117.9', () => {
  assert.deepEqual(SCORERS.map((n) => rmse(scores(n)).toFixed(1)), ['70.5', '143.6', '56.5', '117.9']);
});

test('the share of correctly ordered pairs is 0.500, 0.707, 0.786 and 0.786, and the shift of the last scorer changes no order', () => {
  const high = isHigh(218);
  assert.deepEqual(SCORERS.map((n) => pairShare(scores(n), high).toFixed(3)), ['0.500', '0.707', '0.786', '0.786']);
  assert.deepEqual(ranking(scores('ridge')), ranking(scores('shifted')));
});

test('11 patients followed up: 4, 5, 6 and 6 of them high', () => {
  const high = isHigh(218);
  assert.deepEqual(SCORERS.map((n) => hitsAt(scores(n), high, 11)), [4, 5, 6, 6]);
});

test('equal scores keep the order of the list, and the first k never exceed the high patients', () => {
  assert.deepEqual(ranking(scores('average')).slice(0, 5), [0, 1, 2, 3, 4]);
  assert.equal(hitsAt(scores('ridge'), isHigh(268), 111), 10);
});
