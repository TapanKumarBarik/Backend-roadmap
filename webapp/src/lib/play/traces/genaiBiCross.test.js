import test from 'node:test';
import assert from 'node:assert/strict';
import { COSTS, LADDER, QUERIES, costOf, pipeline } from './genaiBiCross.js';

// The expected numbers are what lesson 05 of the landmark-models track prints: the five queries with their top three and cosines (Section 3 and lab Step 3), the STS-B ladder
// (lab Step 2) and the timings (lab Step 4). The lesson does not print ranks four to ten or the cross-encoder scores; the test pins their order against the full-precision
// run they were taken from.

const PRINTED_TOP3 = {
  'a man plays a guitar': [['A man plays a guitar.', 0.997], ['A man plays the guitar.', 0.992], ['A man is playing a guitar.', 0.981]],
  'someone is cutting vegetables': [['someone is slicing a vegetable.', 0.849], ['A man is slicing vegetables.', 0.808], ['A woman cuts up a vegetable.', 0.775]],
  'a plane is landing': [['A plane is taking off.', 0.754], ['An airplane is flying in the air.', 0.73], ['A plane flying at a distance.', 0.691]],
  'stocks fell today': [['Someone fell off a horse.', 0.258], ['Meat is dropped into a pan.', 0.242], ['Train going down the tracks.', 0.229]],
  'a child is playing outside': [['A kid is playing an instrument.', 0.604], ['A kid plays with a toy phone.', 0.581], ['A boy is playing with a toy.', 0.562]]
};
// The position each candidate takes when sorted by the cross-encoder's full-precision score (printed by the run the stored scores come from).
const CROSS_RANKS = [
  [1, 2, 3, 6, 5, 4, 7, 8, 10, 9], [1, 2, 4, 3, 5, 6, 7, 8, 9, 10], [2, 3, 5, 7, 4, 6, 1, 8, 10, 9], [1, 7, 5, 4, 6, 2, 9, 3, 10, 8], [1, 6, 3, 2, 7, 9, 5, 10, 8, 4]
];

// The cross-encoder scores to two decimals, as Python formatted the full-precision scores (what the piece shows).
const CROSS_SHOWN = [["9.21", "9.13", "9.08", "8.67", "8.95", "9.06", "8.64", "8.34", "7.80", "8.06"], ["8.38", "7.62", "6.04", "6.94", "5.59", "4.74", "4.74", "4.59", "3.12", "1.37"], ["1.36", "0.31", "-2.06", "-5.91", "-1.50", "-2.39", "3.87", "-6.84", "-10.91", "-10.87"], ["-10.58", "-11.30", "-11.26", "-11.26", "-11.29", "-11.02", "-11.32", "-11.21", "-11.34", "-11.31"], ["1.01", "-3.47", "-1.04", "-0.97", "-5.40", "-7.62", "-3.33", "-8.33", "-6.05", "-2.22"]];

test('the stored scores show to two decimals as the full-precision ones do', () => {
  QUERIES.forEach((q, qi) => assert.deepEqual(q.results.map((r) => r.cross.toFixed(2)), CROSS_SHOWN[qi], q.query));
});

test('five queries of ten candidates, cosines falling, and the top three are the ones the lesson prints', () => {
  assert.deepEqual(QUERIES.map((q) => q.query), Object.keys(PRINTED_TOP3));
  for (const q of QUERIES) {
    assert.equal(q.results.length, 10);
    assert.deepEqual(q.results.slice(0, 3).map((r) => [r.text, r.cosine]), PRINTED_TOP3[q.query], q.query);
    for (let i = 1; i < 10; i += 1) assert.ok(q.results[i].cosine <= q.results[i - 1].cosine, `${q.query}: cosines fall down the list`);
  }
});

test('the ladder is the lab\'s: 15.57, 31.74, 57.22, 59.32, 62.10, 86.72 and 88.87, and the padding bug costs 2.10 points', () => {
  assert.deepEqual(LADDER.map((l) => l.score), [15.57, 31.74, 57.22, 59.32, 62.1, 86.72, 88.87]);
  const by = Object.fromEntries(LADDER.map((l) => [l.key, l.score]));
  assert.equal((by.mean - by.padded).toFixed(2), '2.10');
  assert.equal((by.cross - by.bi).toFixed(2), '2.15', 'the lesson: 2.15 points above the bi-encoder');
});

test('with every candidate shortlisted the cross-encoder puts the candidates in the order of the full-precision run', () => {
  QUERIES.forEach((q, qi) => {
    const p = pipeline(qi, 0, 10);
    assert.deepEqual(p.rows.map((r) => r.crossRank), CROSS_RANKS[qi], q.query);
    assert.deepEqual(p.final.map((r) => r.finalRank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

test('the lesson\'s claim: re-ranking the top 10 for "a man plays a guitar" keeps the same top three', () => {
  const p = pipeline(0, 0, 10);
  assert.deepEqual(p.final.slice(0, 3).map((r) => r.text), PRINTED_TOP3['a man plays a guitar'].map(([t]) => t));
});

test('a noisy shortlist is where re-ranking moves things: for "a plane is landing" the helicopter landing on a pad goes from seventh to first', () => {
  const p = pipeline(2, 0, 10);
  assert.equal(p.topBefore.text, 'A plane is taking off.');
  assert.equal(p.topAfter.text, 'A helicopter is landing on a helipad.');
  assert.equal(p.topAfter.biRank, 7);
  assert.equal(p.topChanged, true);
  assert.equal(pipeline(2, 0, 6).topChanged, false, 'a shortlist of six never sees the helicopter, so the answer does not change');
  assert.equal(pipeline(2, 0, 7).topAfter.biRank, 7, 'a shortlist of seven does');
});

test('the threshold: "stocks fell today" has nothing above 0.258, "a child is playing outside" has 0.604, and the answer is "no result" when none passes', () => {
  assert.equal(pipeline(3, 0.4, 10).noResult, true);
  assert.equal(pipeline(3, 0.4, 10).passing, 0);
  assert.equal(pipeline(3, 0.24, 10).passing, 2);
  assert.equal(pipeline(3, 0.258, 10).passing, 1, 'a threshold equal to the cosine lets it through');
  assert.equal(pipeline(4, 0.6, 10).passing, 1, 'only the 0.604 sentence of the child query');
  assert.equal(pipeline(4, 0.61, 10).noResult, true, 'a threshold just above rejects an answerable query too');
  assert.equal(pipeline(0, 0.9, 10).passing, 9);
  const p = pipeline(1, 0.8, 10);
  assert.equal(p.passing, 2);
  assert.deepEqual(p.rows.map((r) => r.passes), [true, true, false, false, false, false, false, false, false, false]);
});

test('a shortlist of 1 changes nothing; below the threshold nothing is scored by the cross-encoder or placed', () => {
  const p = pipeline(2, 0.6, 1);
  assert.equal(p.shortlist, 1);
  assert.deepEqual(p.final.map((r) => r.biRank), [1, 2, 3, 4, 5]);
  const dropped = p.rows.filter((r) => !r.passes);
  assert.equal(dropped.length, 5);
  assert.ok(dropped.every((r) => r.crossRank === undefined && r.finalRank === undefined));
});

test('the cost line uses the lab\'s measurements: 63.6 ms to encode, 0.269 ms to search 1,000, 12.4 ms a pair at 10 pairs (0.12 s printed)', () => {
  assert.equal(COSTS.encodeQueryMs, 63.6);
  assert.equal(COSTS.searchMs, 0.269);
  assert.deepEqual(COSTS.perPairMs, { 10: 12.4, 50: 10.5, 200: 7.9 });
  assert.deepEqual(COSTS.totalS, { 10: 0.12, 50: 0.52, 200: 1.59 });
  const c = costOf(10);
  assert.equal(c.pairMs, 124);
  assert.equal(c.totalMs, 187.9);
  assert.deepEqual(c.allPairsS.map((x) => Number(x.toFixed(1))), [7.9, 12.4], 'about 8 to 12 s to score all 1,000 documents, as the lesson says');
});
