import test from 'node:test';
import assert from 'node:assert/strict';
import { gate, lessonLayer, mixtralCounts, routerTally, tallyTable, tinyCounts, tinyTable } from './genaiMoeRouter.js';

// The expected numbers are what the programs of lesson 12 of the landmark-models track printed (Section 4, "Going deeper", lab Steps 1 and 2) and what lesson 14's Step 2 printed for
// the same counting function. The six tokens' scores below were printed by running Section 4's program with the `print` of the logits added (Python 3.13, random.Random(0)).
const SCORES = [
  [3.741723833128001, 2.715717833574285, 1.5649777781830314, 0.6607177930302275],
  [-3.5512397955487534, -0.6841795939402708, 2.2610219357472454, 1.7380822921076822],
  [-2.5979866487690457, -4.74253898122672, -0.04850638401864469, 1.765248892546316],
  [4.291856518763747, -5.030906164511556, -1.849822001254632, -3.34498472044126],
  [-4.606976922810148, -0.053541816135996706, 0.35500478994407053, 3.445001732417519],
  [-6.073108343434515, -2.0872284629850135, 2.238789142269276, 0.7730921776872657]
];

test('Section 4: the tiny layer has 280 numbers per feed-forward block, a router of 36, 1,156 in total and 596 active at top-2 (4.13 and 2.13 times a dense block)', () => {
  const two = tinyCounts(4, 2);
  assert.deepEqual([two.dense, two.router, two.total, two.active], [280, 36, 1156, 596]);
  assert.equal(two.totalX.toFixed(2), '4.13');
  assert.equal(two.activeX.toFixed(2), '2.13');
  const one = tinyCounts(4, 1);
  assert.deepEqual([one.active, one.activeX.toFixed(2)], [316, '1.13']);
});

test('lab Step 1: every row of the lesson\'s table (experts 1, 4, 8, 64 with top-1 and top-2), including the runs for 6 tokens and the ensemble', () => {
  const printed = [
    [1, 1, 280, '1.00', 280, '1.00', 6, 6], [4, 1, 1156, '4.13', 316, '1.13', 6, 24], [4, 2, 1156, '4.13', 596, '2.13', 12, 24],
    [8, 1, 2312, '8.26', 352, '1.26', 6, 48], [8, 2, 2312, '8.26', 632, '2.26', 12, 48], [64, 1, 18496, '66.06', 856, '3.06', 6, 384], [64, 2, 18496, '66.06', 1136, '4.06', 12, 384]
  ];
  const rows = tinyTable();
  assert.equal(rows.length, printed.length);
  rows.forEach((r, i) => assert.deepEqual([r.experts, r.topK, r.total, r.totalX.toFixed(2), r.active, r.activeX.toFixed(2), r.runs, r.ensembleRuns], printed[i], `row ${i}`));
  const k4 = tinyCounts(8, 4); // "change one thing and predict": top-4 of 8 is 1,192 active, 4.26 times dense
  assert.deepEqual([k4.active, k4.activeX.toFixed(2), k4.total], [1192, '4.26', 2312]);
});

test('Section 4 program with CPython\'s random numbers: the six tokens\' router scores, 6 and 12 expert runs, tokens per expert [2, 0, 2, 2] and [2, 1, 5, 4], token 0 gates 0.736 and 0.264', () => {
  const run = lessonLayer();
  run.scores.forEach((row, t) => row.forEach((v, e) => assert.ok(Math.abs(v - SCORES[t][e]) < 1e-12, `token ${t} expert ${e}: ${v} against ${SCORES[t][e]}`)));
  assert.deepEqual(run.tallies[1], { runs: 6, tally: [2, 0, 2, 2] });
  assert.deepEqual(run.tallies[2], { runs: 12, tally: [2, 1, 5, 4] });
  assert.deepEqual(run.token0.chosen, [0, 1]);
  assert.equal(run.token0.weights[0].toFixed(3), '0.736');
  assert.equal(run.token0.weights[1].toFixed(3), '0.264');
});

test('the gate: a softmax over the chosen scores only, weights sum to 1, unchosen experts get 0, ties go to the lower number', () => {
  const g = gate(SCORES[0], 2);
  assert.deepEqual(g.picked, [true, true, false, false]);
  assert.deepEqual(g.weights.slice(2), [0, 0]);
  assert.ok(Math.abs(g.weights.reduce((a, b) => a + b, 0) - 1) < 1e-15);
  assert.deepEqual(gate(SCORES[0], 1).weights, [1, 0, 0, 0]);
  assert.deepEqual(gate([1, 1, 1, 1], 2).chosen, [0, 1]);
  assert.deepEqual(gate([0, 2, 2, -1], 2).weights, [0, 0.5, 0.5, 0]);
  assert.deepEqual(gate(SCORES[1], 2).chosen, [2, 3]);
});

test('Going deeper: one expert 176,160,768, all 8 in one layer 1,409,286,144, total 46,702,792,704, active 12,879,925,248, 93,405,585,408 bytes and difference 0, experts 96.6%, active 27.6%', () => {
  const m = mixtralCounts(8, 2);
  assert.equal(m.expert, 176_160_768);
  assert.equal(m.allExperts, 1_409_286_144);
  assert.equal(m.total, 46_702_792_704);
  assert.equal(m.active, 12_879_925_248);
  assert.equal(m.bf16Bytes, 93_405_585_408);
  assert.equal(m.matchesFiles, 0);
  assert.equal((100 * m.expertShare).toFixed(1), '96.6');
  assert.equal((100 * m.share).toFixed(1), '27.6');
  assert.equal(m.gb.toFixed(1), '93.4');
  assert.equal(m.gib.toFixed(1), '87.0');
  assert.equal(m.activeGb.toFixed(1), '25.8');
  assert.equal(m.activeGib.toFixed(1), '24.0');
});

test('lesson 14 Step 2: 16 experts, top-4, top-1 and 64 experts with Mixtral\'s widths', () => {
  const printed = [[8, 2, 46_702_792_704, 12_879_925_248, '87.0', '27.6'], [16, 2, 91_800_997_888, 12_880_973_824, '171.0', '14.0'], [8, 4, 46_702_792_704, 24_154_214_400, '87.0', '51.7'], [8, 1, 46_702_792_704, 7_242_780_672, '87.0', '15.5'], [64, 2, 362_390_228_992, 12_887_265_280, '675.0', '3.6']];
  for (const [e, k, total, active, gib, share] of printed) {
    const m = mixtralCounts(e, k);
    assert.deepEqual([m.total, m.active, m.gib.toFixed(1), (100 * m.share).toFixed(1)], [total, active, gib, share], `${e} experts, top-${k}`);
  }
});

test('lab Step 2: tokens per expert for seeds 0 to 5 with 6 tokens, idle experts and busiest expert, and seeds 0 to 2 with 600 tokens', () => {
  const printed = [[[1, 0, 2, 3], 1, 3], [[2, 3, 0, 1], 1, 3], [[0, 3, 1, 2], 1, 3], [[1, 1, 3, 1], 0, 3], [[2, 2, 1, 1], 0, 2], [[0, 1, 4, 1], 1, 4]];
  tallyTable(6).forEach((r, i) => assert.deepEqual([r.counts, r.idle, r.busiest], printed[i], `seed ${i}`));
  const big = [[182, 141, 125, 152], [115, 186, 132, 167], [175, 183, 87, 155]];
  for (let s = 0; s < 3; s += 1) assert.deepEqual(routerTally(s, 600).counts, big[s], `seed ${s}, 600 tokens`);
  assert.equal(routerTally(0, 600).even, 150);
});
