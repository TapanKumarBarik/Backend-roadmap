import test from 'node:test';
import assert from 'node:assert/strict';
import { BM25, C, DENSE, DENSE_ALONE_RECALL1, FILTER_RUNS, GOLD, RECALL, WEIGHT_RUNS, fuse, goldRank, recordedAt } from './genaiLcFusion.js';

// The expected values are what lesson 09's Program 2b printed (the three lists and the arithmetic of the fusion for the Orion backup question), Program 2's table, the lab's weight run and Program 3.

const fixed = (x) => x.toFixed(5);

test('Program 2b: the lists and the constant', () => {
  assert.equal(C, 60);
  assert.deepEqual(DENSE, ['Orion-backups', 'Orion-audit', 'Orion-invoices', 'Vega-backups', 'Orion-uploads']);
  assert.deepEqual(BM25, ['Vega-backups', 'Vega-invoices', 'Orion-backups', 'Orion-invoices', 'Orion-audit']);
  assert.equal(GOLD, 'Orion-backups');
});

test('Program 2b: equal weights give the fused list of the lesson and the four sums it printed', () => {
  const f = fuse(0.5, 0.5);
  assert.deepEqual(f.map((r) => r.id), ['Orion-backups', 'Vega-backups', 'Orion-audit', 'Orion-invoices', 'Vega-invoices', 'Orion-uploads']);
  const parts = f.slice(0, 4).map((r) => [r.id, fixed(r.dense), fixed(r.bm25), fixed(r.score)]);
  assert.deepEqual(parts, [
    ['Orion-backups', '0.00820', '0.00794', '0.01613'],
    ['Vega-backups', '0.00781', '0.00820', '0.01601'],
    ['Orion-audit', '0.00806', '0.00769', '0.01576'],
    ['Orion-invoices', '0.00794', '0.00781', '0.01575']
  ]);
  assert.equal(goldRank(f), 1);
});

test('the four leading documents are within 2.4 percent of each other, and the right one wins by 0.00012', () => {
  const f = fuse(0.5, 0.5);
  assert.equal((Math.round(((f[0].score - f[3].score) / f[3].score) * 1000) / 10).toFixed(1), '2.4');
  assert.equal((f[0].score - f[1].score).toFixed(5), '0.00012');
});

test('a document in one list only has one part; the rank is the position in that list', () => {
  const f = fuse(0.5, 0.5);
  const uploads = f.find((r) => r.id === 'Orion-uploads');
  assert.equal(uploads.bm25, 0);
  assert.deepEqual(uploads.ranks, { dense: 5 });
  assert.equal(fixed(uploads.score), '0.00769');
});

test('weights move the order: a heavy keyword list puts Vega\'s backup sentence first, a heavy vector list keeps the right one first', () => {
  assert.equal(fuse(0.9, 0.1)[0].id, 'Vega-backups');
  assert.equal(goldRank(fuse(0.9, 0.1)), 2);
  assert.equal(fuse(0.1, 0.9)[0].id, 'Orion-backups');
  assert.equal(fuse(0, 1)[0].id, 'Orion-backups');
  assert.deepEqual(fuse(0, 1).slice(0, 5).map((r) => r.id), DENSE);
});

test('the lab\'s weight run (recall@1 on the 16 paraphrase questions): [0.5, 0.5] 0.50, [0.1, 0.9] 0.69, [0.9, 0.1] 0.38, against 0.88 for the vector retriever alone', () => {
  assert.deepEqual(WEIGHT_RUNS.map((r) => [r.bm25, r.dense, r.recall1]), [[0.1, 0.9, 0.69], [0.5, 0.5, 0.5], [0.9, 0.1, 0.38]]);
  assert.equal(DENSE_ALONE_RECALL1, 0.88);
  assert.equal(recordedAt(0.1).recall1, 0.69);
  assert.equal(recordedAt(0.3), null);
  assert.equal(recordedAt(1 - 0.9), recordedAt(0.1), 'a slider step that is not exactly 0.1 in floating point still finds it');
});

test('Program 2: the recorded table', () => {
  const line = (r) => `${r.name} ${r.r1.toFixed(2)} ${r.r3.toFixed(2)} ${r.mrr.toFixed(2)}`;
  assert.deepEqual(RECALL.paraphrase.map(line), ['dense 0.88 1.00 0.93', 'bm25 0.25 0.50 0.40', 'bm25 normalised 0.31 0.56 0.47', 'dense+bm25 0.50 0.94 0.69', 'dense+bm25n 0.56 0.94 0.74']);
  assert.deepEqual(RECALL.keyword.map(line), ['dense 0.94 1.00 0.97', 'bm25 0.50 0.81 0.66', 'bm25 normalised 0.38 0.81 0.60', 'dense+bm25 0.62 0.88 0.78', 'dense+bm25n 0.50 0.88 0.72']);
});

test('Program 3: the filter counts, two tenants and seven', () => {
  assert.deepEqual(FILTER_RUNS[0].rows.map((r) => [r.k, r.pre, r.post, r.empty]), [[1, 16, 8, 8], [2, 16, 16, 0], [4, 16, 16, 0]]);
  assert.deepEqual(FILTER_RUNS[1].rows.map((r) => [r.k, r.pre, r.post]), [[1, 16, 4], [4, 16, 9], [8, 16, 15]]);
  assert.deepEqual(FILTER_RUNS.map((r) => [r.tenants, r.docs]), [[2, 16], [7, 56]]);
});
