import test from 'node:test';
import assert from 'node:assert/strict';
import { GRADES, MAX_DROP, RUN_A, RUN_B, SLICES, ap, dcg, dcgPieces, hitRate, idealGrades, metrics, ndcg, precision, recall, rr, sliceGate } from './genaiRagMetrics.js';
import { pyFixed } from './genaiPromptFormat.js';

// The expected values are what lesson 12's Program 1 printed (copied from the lesson text).

const three = (x) => pyFixed(x, 3);
const rel = { d1: 3, d4: 2, d7: 1 }; // the lesson's dict holds only the relevant documents; GRADES adds the two zeros

test('the labels and the two runs', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(GRADES).filter(([, g]) => g > 0)), rel);
  assert.deepEqual(RUN_A, ['d4', 'd9', 'd1', 'd2', 'd7']);
  assert.deepEqual(RUN_B, ['d1', 'd9', 'd4', 'd7', 'd2']);
});

function line(run, k, r = GRADES) {
  return `hit ${hitRate(run, r, k).toFixed(0)}  recall ${three(recall(run, r, k))}  precision ${three(precision(run, r, k))}  rr ${three(rr(run, r, k))}  ap ${three(ap(run, r, k))}  ndcg ${three(ndcg(run, r, k))}`;
}

test('Program 1: the four lines of the first block, for A and B at k = 3 and 5', () => {
  assert.equal(line(RUN_A, 3), 'hit 1  recall 0.667  precision 0.667  rr 1.000  ap 0.556  ndcg 0.692');
  assert.equal(line(RUN_A, 5), 'hit 1  recall 1.000  precision 0.600  rr 1.000  ap 0.756  ndcg 0.733');
  assert.equal(line(RUN_B, 3), 'hit 1  recall 0.667  precision 0.667  rr 1.000  ap 0.556  ndcg 0.905');
  assert.equal(line(RUN_B, 5), 'hit 1  recall 1.000  precision 0.600  rr 1.000  ap 0.806  ndcg 0.951');
});

test('the same with the lesson\'s own dict (only the relevant documents) gives the same numbers', () => {
  assert.equal(line(RUN_A, 3, rel), line(RUN_A, 3));
  assert.equal(line(RUN_B, 5, rel), line(RUN_B, 5));
});

test('the DCG pieces of run A at k = 3: 3.000, 0.000, 3.500, DCG 6.500, ideal 9.393', () => {
  const p = dcgPieces(RUN_A, GRADES, 3);
  assert.deepEqual(p.map((x) => [x.rank, x.doc, x.grade, x.gain, three(x.value)]), [[1, 'd4', 2, 3, '3.000'], [2, 'd9', 0, 0, '0.000'], [3, 'd1', 3, 7, '3.500']]);
  assert.equal(three(dcg(RUN_A.slice(0, 3).map((d) => GRADES[d]))), '6.500');
  assert.deepEqual(idealGrades(GRADES, 3), [3, 2, 1]);
  assert.equal(three(dcg(idealGrades(GRADES, 3))), '9.393');
});

test('the three conventions for nDCG@3: A 0.691, 0.735, 0.692 and B 0.757, 0.840, 0.905', () => {
  const m = (run) => ['paper', 'linear', 'exp'].map((c) => three(ndcg(run, GRADES, 3, c)));
  assert.deepEqual(m(RUN_A), ['0.691', '0.735', '0.692']);
  assert.deepEqual(m(RUN_B), ['0.757', '0.840', '0.905']);
});

test('five metrics see no difference between A and B at k = 3, and nDCG does', () => {
  const a = metrics(RUN_A, GRADES, 3);
  const b = metrics(RUN_B, GRADES, 3);
  for (const key of ['hit', 'recall', 'precision', 'rr', 'ap']) assert.equal(three(a[key]), three(b[key]), key);
  assert.notEqual(three(a.ndcg.exp), three(b.ndcg.exp));
});

test('with binary labels a perfect list scores 1 under the exponential and the linear convention', () => {
  const binary = { d1: 1, d4: 1, d7: 1, d2: 0, d9: 0 };
  assert.equal(ndcg(['d1', 'd4', 'd7', 'd2', 'd9'], binary, 3, 'exp'), 1);
  assert.equal(ndcg(['d1', 'd4', 'd7', 'd2', 'd9'], binary, 3, 'linear'), 1);
});

test('edge cases: no relevant document scores 0 and nothing divides by zero', () => {
  const none = { d1: 0, d2: 0, d4: 0, d7: 0, d9: 0 };
  const m = metrics(RUN_A, none, 3);
  assert.deepEqual([m.hit, m.recall, m.precision, m.rr, m.ap, m.ndcg.exp, m.ndcg.linear, m.ndcg.paper], [0, 0, 0, 0, 0, 0, 0, 0]);
});

test('the slice gate: prose rises 0.750 to 0.900, sku falls 0.900 to 0.400, all 0.780 to 0.800, and the gate fails on sku', () => {
  const g = sliceGate();
  const s = (r) => `${r.name} ${r.queries} ${three(r.before)} ${three(r.after)} ${r.change >= 0 ? '+' : ''}${three(r.change)}`;
  assert.deepEqual(g.rows.map(s), ['prose 80 0.750 0.900 +0.150', 'sku 20 0.900 0.400 -0.500']);
  assert.equal(s(g.all), 'all 100 0.780 0.800 +0.020');
  assert.deepEqual(g.failed, ['sku']);
  assert.equal(g.pass, false);
  assert.equal(MAX_DROP, 0.03);
  assert.deepEqual(SLICES, { prose: [80, 60, 72], sku: [20, 18, 8] });
  assert.equal(sliceGate({ prose: [80, 60, 72], sku: [20, 18, 17] }).pass, false, '17 of 20 is a drop of 0.05, more than 0.03');
  assert.equal(sliceGate({ prose: [80, 60, 72], sku: [20, 18, 18] }).pass, true);
});
