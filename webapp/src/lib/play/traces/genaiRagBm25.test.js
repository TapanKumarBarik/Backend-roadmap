import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, DEFAULT_QUERY, DOCS, LENGTHS, SCIFACT_N, TF_COLUMN, byLength, idf, idfRange, saturation, score, tokenize } from './genaiRagBm25.js';
import { pyFixed } from './genaiPromptFormat.js';

// The expected values are what lesson 06's Program 1 and Program 2 printed (copied from the lesson text).

const four = (x) => pyFixed(x, 4);
const three = (x) => pyFixed(x, 3);

test('Program 1: lengths, average length and the three idf values', () => {
  const r = score(DEFAULT_QUERY);
  assert.equal(r.n, 4);
  assert.deepEqual(r.lengths, [9, 7, 7, 16]);
  assert.equal(r.avgdl, 9.75);
  assert.deepEqual(r.terms.map((t) => [t.term, t.df, four(t.idf)]), [['early', 2, '0.6931'], ['cancellation', 2, '0.6931'], ['fee', 3, '0.3567']]);
  assert.deepEqual(DEFAULTS, { k1: 1.2, b: 0.75 });
});

test('Program 1: every contribution the lesson printed, with tf and the length constant K', () => {
  const r = score(DEFAULT_QUERY);
  const rows = r.terms.map((t) => t.rows.map((x) => [x.id, x.tf, x.dl, three(x.K), four(x.part)]));
  assert.deepEqual(rows[0], [['d1', 1, 9, '1.131', '0.7157'], ['d4', 2, 16, '1.777', '0.8075']]);
  assert.deepEqual(rows[1], [['d1', 1, 9, '1.131', '0.7157'], ['d4', 2, 16, '1.777', '0.8075']]);
  assert.deepEqual(rows[2], [['d1', 1, 9, '1.131', '0.3683'], ['d2', 1, 7, '0.946', '0.4032'], ['d4', 1, 16, '1.777', '0.2826']]);
});

test('Program 1: the ranking d4, d1, d2 with the printed totals, and d3 is not scored', () => {
  const r = score(DEFAULT_QUERY);
  assert.deepEqual(r.ranking.map((x) => [x.id, four(x.score)]), [['d4', '1.8976'], ['d1', '1.7996'], ['d2', '0.4032']]);
  assert.deepEqual(r.unscored, ['d3']);
});

test('the worked example by hand: doubling the count raised the contribution by 13 percent', () => {
  const r = score(DEFAULT_QUERY);
  const early = r.terms[0].rows;
  assert.equal(Math.round(100 * (early[1].part / early[0].part - 1)), 13);
});

test('a query with a word no document holds adds nothing, and d3 can be reached by a word of its own', () => {
  const r = score('xyzzy refunds');
  assert.deepEqual(r.ranking.map((x) => x.id), ['d3']);
  assert.equal(r.terms[0].df, 0);
  assert.equal(r.terms[0].rows.length, 0);
  assert.deepEqual(score('').ranking, []);
  assert.deepEqual(tokenize('ERR_4092 rate-limit'), ['err', '4092', 'rate', 'limit']);
});

test('a repeated query word counts once, as in the lesson\'s ranker (it scores set(query terms))', () => {
  assert.equal(score('fee fee fee').terms.length, 1);
  assert.equal(four(score('fee fee fee').ranking[0].score), '0.4032');
});

test('with k1 = 0 the score only asks whether the term is present, so d1 and d4 tie and the id breaks the tie', () => {
  const r = score(DEFAULT_QUERY, 0, 0.75);
  assert.equal(r.ranking[0].id, 'd1');
  assert.equal(four(r.ranking[0].score), four(r.ranking[1].score));
  assert.equal(r.ranking[1].id, 'd4');
});

test('Program 2: the largest and smallest idf for 5,183 documents', () => {
  assert.equal(SCIFACT_N, 5183);
  const r = idfRange();
  assert.equal(three(r.largest), '8.148');
  assert.equal(pyFixed(r.smallest, 5), '0.00010');
  assert.equal(four(idf(4, 2)), '0.6931');
});

test('Program 2: the term-frequency table for every k1 column the lesson printed', () => {
  const printed = {
    0: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
    0.6: [1.0, 1.231, 1.333, 1.429, 1.509, 1.581, 1.599],
    1.2: [1.0, 1.375, 1.571, 1.774, 1.964, 2.148, 2.197],
    2: [1.0, 1.5, 1.8, 2.143, 2.5, 2.885, 2.994],
    5: [1.0, 1.714, 2.25, 3.0, 4.0, 5.455, 5.97]
  };
  assert.deepEqual(TF_COLUMN, [1, 2, 3, 5, 10, 50, 1000]);
  for (const [k1, col] of Object.entries(printed)) {
    assert.deepEqual(saturation(Number(k1)).map((r) => three(r.factor)), col.map((v) => v.toFixed(3)), `k1 = ${k1}`);
  }
  assert.equal(three(saturation(1.2)[6].share), '0.999');
});

test('Program 2: tf = 3 in a short, an average and a long document, for every b the lesson printed', () => {
  const printed = { 0: [1.571, 1.571, 1.571], 0.25: [1.664, 1.571, 1.294], 0.75: [1.886, 1.571, 0.957], 1: [2.02, 1.571, 0.846] };
  assert.deepEqual(LENGTHS, [50, 225, 900]);
  for (const [b, col] of Object.entries(printed)) {
    assert.deepEqual(byLength(1.2, Number(b)).map((r) => three(r.factor)), col.map((v) => v.toFixed(3)), `b = ${b}`);
  }
});

test('the documents are the lesson\'s four lines', () => {
  assert.equal(DOCS.length, 4);
  assert.equal(DOCS[3].text.split(' ').length, 16);
});
