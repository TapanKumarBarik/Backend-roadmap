import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTEXTS, PRESETS, asMha, attentionParams, bytesText, divisors, kind, kvBytes, kvBytesPerToken, sequencesThatFit, summary, table } from './genaiKvHeads.js';

// The expected numbers are the ones lesson 08 of track 02 prints: the program of "Going deeper" (Llama 3 8B sizes, 32 key/value heads, 8, 4, 1), its Step A (three configs read
// from config.json) and the program of Section 4 (the cost of heads at d_model = 12). They were checked by running the lesson's own arithmetic in Python.
const llama = PRESETS.llama8b;

test('lesson table: attention parameters per block and cache bytes per token for 32, 8, 4 and 1 key/value heads', () => {
  const expected = { 32: [67108864, 524288], 8: [41943040, 131072], 4: [37748736, 65536], 1: [34603008, 16384] };
  for (const [kv, [params, perToken]] of Object.entries(expected)) {
    const cfg = { ...llama, kvHeads: Number(kv) };
    assert.equal(attentionParams(cfg).block, params, `params at ${kv}`);
    assert.equal(kvBytesPerToken(cfg), perToken, `bytes per token at ${kv}`);
  }
});

test('Llama 3 8B: 131,072 bytes per token, 1.000 GiB at 8,192 tokens, 25.0% of multi-head; MQA would be 0.125 GiB and 3.1%', () => {
  const s = summary(llama, 8192);
  assert.equal(s.perToken, 131072);
  assert.equal(s.sequenceGiB, 1);
  assert.equal(s.shareOfMha, 0.25);
  assert.equal(s.kind, 'GQA');
  assert.equal(s.hidden, 4096);
  assert.equal(s.group, 4);
  assert.equal(s.mhaPerToken, 524288);
  const mqa = summary({ ...llama, kvHeads: 1 }, 8192);
  assert.equal(mqa.sequenceGiB, 0.125);
  assert.equal(Math.round(mqa.shareOfMha * 1000) / 10, 3.1);
  assert.equal(mqa.kind, 'MQA');
  assert.equal(summary({ ...llama, kvHeads: 32 }, 8192).sequenceGiB, 4);
  assert.equal(summary({ ...llama, kvHeads: 4 }, 8192).sequenceGiB, 0.5);
  assert.equal(kvBytes(llama, 8192), 2 ** 30);
});

test('32 to 8 key/value heads removes 25,165,824 of the 67,108,864 attention parameters of a block (37.5%)', () => {
  const s = summary(llama, 8192);
  assert.equal(s.paramsRemoved, 25165824);
  assert.equal(s.paramsRemovedShare, 0.375);
  assert.equal(attentionParams(asMha(llama)).block, 67108864);
});

test('Step 1 by hand: with 8 key/value heads W_K is 4096 x 1024 = 4,194,304 and the block holds 2 x 16,777,216 + 2 x 4,194,304', () => {
  const p = attentionParams(llama);
  assert.equal(p.q, 16777216);
  assert.equal(p.o, 16777216);
  assert.equal(p.k, 4194304);
  assert.equal(p.v, 4194304);
  assert.equal(p.block, 41943040);
  assert.equal(p.all, 32 * 41943040);
});

test('Step A: GPT-2 small has 12 key/value heads of 12 and costs 36,864 bytes per token, 0.281 GiB at 8,192 tokens; 4 d^2 = 2,359,296 per block', () => {
  const g = PRESETS.gpt2;
  assert.equal(kvBytesPerToken(g), 36864);
  assert.equal(summary(g, 8192).sequenceGiB.toFixed(3), '0.281');
  assert.equal(attentionParams(g).block, 4 * 768 * 768);
  assert.equal(summary(g, 8192).kind, 'MHA');
});

test('Section 4: at d_model = 12 the four projections hold 576 = 4 d^2 numbers for every head count', () => {
  for (const heads of [1, 2, 3, 4, 6, 12]) {
    const cfg = { layers: 1, heads, kvHeads: heads, headDim: 12 / heads };
    assert.equal(attentionParams(cfg).block, 576, `h = ${heads}`);
  }
});

test('the table lists every key/value head count that divides the query heads, largest first, with the lesson rows among them', () => {
  const rows = table(llama, 8192);
  assert.deepEqual(rows.map((r) => r.kvHeads), [32, 16, 8, 4, 2, 1]);
  assert.deepEqual(rows.map((r) => r.kind), ['MHA', 'GQA', 'GQA', 'GQA', 'GQA', 'MQA']);
  const byKv = Object.fromEntries(rows.map((r) => [r.kvHeads, r]));
  assert.equal(byKv[8].blockParams, 41943040);
  assert.equal(byKv[1].perToken, 16384);
  assert.equal(byKv[32].shareOfMha, 1);
  assert.deepEqual(divisors(12), [1, 2, 3, 4, 6, 12]);
});

test('kind: a count that does not divide the query heads is refused', () => {
  assert.equal(kind(32, 8), 'GQA');
  assert.equal(kind(32, 32), 'MHA');
  assert.equal(kind(32, 1), 'MQA');
  assert.equal(kind(32, 5), null);
  assert.equal(kind(32, 64), null);
  assert.equal(kind(1, 1), 'MHA');
});

test('bytes are written the way the lesson writes them, and a cache budget turns into a count of sequences', () => {
  assert.equal(bytesText(131072), '128.00 KiB');
  assert.equal(bytesText(2 ** 30), '1.000 GiB');
  assert.equal(bytesText(512), '512 bytes');
  assert.equal(bytesText(5 * 2 ** 20), '5.00 MiB');
  assert.equal(bytesText(2 ** 27), '0.125 GiB');
  assert.equal(bytesText(36864 * 8192), '0.281 GiB');
  assert.equal(sequencesThatFit(llama, 8192, 16), 16);
  assert.equal(sequencesThatFit({ ...llama, kvHeads: 32 }, 8192, 16), 4);
  assert.equal(CONTEXTS[4], 8192);
  assert.equal(CONTEXTS.at(-1), 262144);
});
