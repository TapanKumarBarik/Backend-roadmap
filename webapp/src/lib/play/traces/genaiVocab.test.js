import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, breakdown, configFor, largestVocab, lessonRows, readCost, toyCurve } from './genaiVocab.js';

// The expected numbers were produced by running the lesson's own Python (lesson 08 of track 01: the Section 5 program and lab Step 1) and pasting what it printed; the totals are
// the exact integers it computes. The lesson's table and its text print the same numbers rounded.
const pct = (x) => Math.round(x * 1000) / 10;

test('Section 5: Llama 3 8B has 8,030,261,248 parameters and 1,050,673,152 of them (13.1%) are the two vocabulary matrices', () => {
  const b = breakdown(configFor(PRESETS.llama8b));
  assert.equal(b.total, 8030261248);
  assert.equal(b.vocabParams, 1050673152);
  assert.equal(b.embedding, 525336576);
  assert.equal(b.output, 525336576);
  assert.equal(b.body, 6979588096);
  assert.equal(pct(b.share), 13.1);
  assert.equal(b.attention, 4096 * 32 * 128 * 2 + 4096 * 8 * 128 * 2);
});

test('Section 5: Llama 3.2 1B (tied) has 1,235,814,400 parameters, 262,668,288 (21.3%) for the vocabulary, and a body of 973,146,112', () => {
  const b = breakdown(configFor(PRESETS.llama1b));
  assert.equal(b.total, 1235814400);
  assert.equal(b.vocabParams, 262668288);
  assert.equal(b.output, 0, 'tied: the output matrix is the embedding');
  assert.equal(b.body, 973146112);
  assert.equal(pct(b.share), 21.3);
  assert.equal(b.perLayer, 60821504);
});

test('Section 5 table: the share of the weights by vocabulary size for the 8B untied, the 1B tied and the 1B if untied', () => {
  const rows = [[32000, 3.6, 6.3, 11.9], [64000, 7.0, 11.9, 21.2], [128256, 13.1, 21.3, 35.1], [256000, 23.1, 35.0, 51.9], [500000, 37.0, 51.3, 67.8]];
  for (const [vocab, a, b, c] of rows) {
    assert.equal(pct(breakdown(configFor(PRESETS.llama8b, { vocab })).share), a, `8B at ${vocab}`);
    assert.equal(pct(breakdown(configFor(PRESETS.llama1b, { vocab })).share), b, `1B tied at ${vocab}`);
    assert.equal(pct(breakdown(configFor(PRESETS.llama1b, { vocab, tied: false })).share), c, `1B untied at ${vocab}`);
  }
  assert.equal(breakdown(configFor(PRESETS.llama1b, { vocab: 32000, tied: false })).total, 1104218112);
});

test('Section 4: the 1B body with a 256,000 vocabulary and separate matrices is 2,021,722,112 parameters, 51.9% vocabulary, about 4.04 GB in fp16', () => {
  const b = breakdown(configFor(PRESETS.llama1b, { vocab: 256000, tied: false }));
  assert.equal(b.total, 2021722112);
  assert.equal(b.vocabParams, 1048576000);
  assert.equal(pct(b.share), 51.9);
  assert.equal(Math.round((b.total * 2) / 1e7) / 100, 4.04);
  assert.equal(b.body, 973146112);
});

test('lab Step 1: the largest vocabulary for a share of the 1B body, tied and untied (52,796 and 26,398 at 10%; 118,792 and 59,396 at 20%; 475,169 and 237,584 at 50%)', () => {
  const body = breakdown(configFor(PRESETS.llama1b)).body;
  const table = { 0.1: [52796, 26398], 0.15: [83853, 41926], 0.2: [118792, 59396], 0.25: [158389, 79194], 0.35: [255860, 127930], 0.5: [475169, 237584] };
  for (const [share, [tied, untied]] of Object.entries(table)) {
    assert.equal(largestVocab(Number(share), true, body, 2048), tied, `tied at ${share}`);
    assert.equal(largestVocab(Number(share), false, body, 2048), untied, `untied at ${share}`);
  }
  assert.equal(body / 2048, 475169, 'at 50% the vocabulary equals the body: B / (m d)');
});

test('Section 6: reading the output matrix for one token takes 0.26, 1.05, 2.10 and 4.10 ms at an assumed 1000 GB/s (d = 4096, fp16)', () => {
  assert.deepEqual([32000, 128256, 256000, 500000].map((v) => Math.round(readCost(v, 4096, 1000).ms * 100) / 100), [0.26, 1.05, 2.1, 4.1]);
  assert.equal(readCost(128256, 4096, 1000).bytes, 1050673152);
  assert.deepEqual([16000, 64000, 128000, 500000].map((v) => Math.round(readCost(v, 4096, 1).bytes / 1e6)), [131, 524, 1049, 4096]);
});

test('moving the hidden size scales the body the way the preset does, and the preset itself is untouched', () => {
  const half = configFor(PRESETS.llama8b, { hidden: 2048 });
  assert.equal(half.ffn, 7168);
  assert.equal(configFor(PRESETS.llama1b, { hidden: 4096 }).ffn, 16384);
  assert.equal(configFor(PRESETS.llama8b).ffn, 14336);
  assert.ok(breakdown(half).share > breakdown(configFor(PRESETS.llama8b)).share, 'a narrower model spends a larger share on the same vocabulary');
});

test('lab Step 2 (lesson 08): the 102-word corpus is 534 tokens with 26 entries, and 436, 392, 328, 253, 177, 137, 102 with 31, 36, 46, 66, 106, 146, 181; tokens saved per added entry 19.60, 8.80, 6.40, 3.75, 1.90, 1.00, 1.00', () => {
  const rows = lessonRows(toyCurve());
  assert.deepEqual(rows.map((r) => r.vocab), [26, 31, 36, 46, 66, 106, 146, 181]);
  assert.deepEqual(rows.map((r) => r.tokens), [534, 436, 392, 328, 253, 177, 137, 102]);
  assert.deepEqual(rows.map((r) => r.tableKiB), [208, 248, 288, 368, 528, 848, 1168, 1448]);
  assert.deepEqual(rows.slice(1).map((r) => r.gain.toFixed(2)), ['19.60', '8.80', '6.40', '3.75', '1.90', '1.00', '1.00']);
  assert.equal(rows[0].gain, null);
});
