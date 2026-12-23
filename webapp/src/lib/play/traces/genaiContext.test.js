import test from 'node:test';
import assert from 'node:assert/strict';
import { LEASE, MODELS, attentionMadds, fitCount, fitWindow, fixed2, kvBytesPerToken, kvGiB, llama70, pagedGiB, promptWork, pyFixed, reservedGiB, uniform } from './genaiContext.js';

// Expected values are what the lesson's own programs print (lesson 11 of track 01: Section 5, Steps 1 to 4), run again with Python 3.13 and, for Step 4, with the real Llama 3
// tokenizer of `transformers` 5.27.1: the system message is 7 tokens, every question 25, every answer 31 and the new question 10 (the whole prompt is 824).

const lease = (over = {}) => {
  const c = { ...LEASE, ...over };
  return fitWindow({ window: c.window, reserve: c.reserve, system: c.system, exchanges: uniform(c.exchanges, c.user, c.assistant), question: c.question });
};

test('Step 4: the whole lease conversation is 824 prompt tokens, 824 + 300 = 1,124 does not fit a 1,024 window and 200 is the largest max_tokens that would have been accepted', () => {
  const r = lease();
  assert.equal(r.whole, 824);
  assert.equal(r.wholeFits, false);
  assert.equal(r.largestMaxTokens, 200);
  assert.equal(r.whole + 300, 1124);
});

test('Step 4: dropping the two oldest exchanges (66 tokens each) keeps 10 of 12, 692 prompt tokens + 300 = 992, and 12 exchanges cost 792 on their own', () => {
  const r = lease();
  assert.deepEqual([r.dropped, r.kept, r.promptKept, r.total, r.fits], [2, 10, 692, 992, true]);
  assert.equal(r.perExchange, 66);
  assert.equal(r.exchangesAlone, 792);
});

test('a conversation that fits drops nothing; a window too small for even the question drops every exchange and still does not fit', () => {
  const fits = lease({ window: 2048 });
  assert.deepEqual([fits.dropped, fits.promptKept, fits.fits], [0, 824, true]);
  const tiny = lease({ window: 100 });
  assert.deepEqual([tiny.kept, tiny.dropped, tiny.fits], [0, 12, false]);
  assert.equal(tiny.promptKept, 1 + 5 * 2 + 4 + 7 + 10);
  assert.equal(lease({ reserve: 0, window: 824 }).dropped, 0, 'with no reservation 824 fits an 824 window exactly');
  assert.equal(lease({ reserve: 1, window: 824 }).dropped, 1);
});

test('Section 5 table: KV bytes per token and GiB for 4,096, 32,768 and 131,072 tokens, six models', () => {
  const expected = {
    'llama2-7b': [512, '2.00', '16.00', '64.00'],
    'llama2-70b': [320, '1.25', '10.00', '40.00'],
    'llama31-8b': [128, '0.50', '4.00', '16.00'],
    'llama31-70b': [320, '1.25', '10.00', '40.00'],
    'nemo-12b': [160, '0.62', '5.00', '20.00'],
    'qwen25-72b': [320, '1.25', '10.00', '40.00']
  };
  for (const [key, [kib, a, b, c]] of Object.entries(expected)) {
    const spec = MODELS[key];
    assert.equal(kvBytesPerToken(spec) / 1024, kib, key);
    assert.deepEqual([4096, 32768, 131072].map((n) => fixed2(kvGiB(spec, n))), [a, b, c], key);
  }
  assert.equal(fixed2(0.625), '0.62', 'Python rounds the tie to even');
  assert.equal(fixed2(1.25), '1.25');
  assert.equal(kvBytesPerToken(MODELS['llama31-70b']), 327680);
});

test('Step 1: 2dN^2 multiply-adds, exactly 4 times more for every doubling, and the causal count approaches one half (d = 4)', () => {
  const printed = { 8: [512, 288], 16: [2048, 1088], 32: [8192, 4224], 64: [32768, 16640], 128: [131072, 66048] };
  for (const [n, [full, causal]] of Object.entries(printed)) {
    assert.equal(attentionMadds(Number(n), 4), full, `N ${n}`);
    assert.equal(attentionMadds(Number(n), 4, true), causal, `N ${n} causal`);
  }
  assert.equal(pyFixed(attentionMadds(8, 4, true) / attentionMadds(8, 4), 3), '0.562');
  assert.equal(pyFixed(attentionMadds(128, 4, true) / attentionMadds(128, 4), 3), '0.504');
  assert.deepEqual([16, 32, 64].map((n) => pyFixed(attentionMadds(n, 4, true) / attentionMadds(n, 4), 3)), ['0.531', '0.516', '0.508']);
  assert.equal(attentionMadds(256, 4) / attentionMadds(128, 4), 4);
});

test('Step 2: Llama-3.1-70B has 70,553,706,496 parameters, 136.9 GFLOPs of matrix work per token, attention 2,621,440 x N^2, and the two are equal at N = 52,224 (104,448 causal)', () => {
  const m = llama70();
  assert.equal(m.parameters, 70553706496);
  assert.equal(m.parameters * 2, 141107412992);
  assert.equal(m.layerWeights, 855638016);
  assert.equal(m.attentionWeights, 150994944);
  assert.equal(m.mlpWeights, 704643072);
  assert.equal((m.perTokenLinear / 1e9).toFixed(1), '136.9');
  assert.equal(m.perTokenSquare, 2621440);
  assert.equal(Math.round(m.crossover), 52224);
  assert.equal(Math.round(2 * m.crossover), 104448);
});

test('Step 2: the table of linear TFLOPs, attention TFLOPs, attention share and the growth of the total, 1,024 to 131,072 tokens', () => {
  const printed = [
    [1024, '140.2', '2.7', '1.9%', null], [2048, '280.4', '11.0', '3.8%', '2.04'], [4096, '560.8', '44.0', '7.3%', '2.08'], [8192, '1,121.5', '175.9', '13.6%', '2.15'],
    [16384, '2,243.0', '703.7', '23.9%', '2.27'], [32768, '4,486.0', '2,814.7', '38.6%', '2.48'], [65536, '8,972.0', '11,259.0', '55.7%', '2.77'], [131072, '17,944.0', '45,036.0', '71.5%', '3.11']
  ];
  const f1 = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  let previous = null;
  for (const [n, linear, attention, share, growth] of printed) {
    const w = promptWork(n);
    assert.deepEqual([f1(w.linear), f1(w.attention), `${(w.share * 100).toFixed(1)}%`], [linear, attention, share], `N ${n}`);
    if (growth) assert.equal((w.total / previous).toFixed(2), growth, `N ${n}`);
    previous = w.total;
  }
  assert.equal(promptWork(131072).attention / promptWork(1024).attention, 16384, 'the lesson\'s 16,384x for the attention alone');
});

test('Step 3: 320 KiB per token; a 400 GiB pool holds 10 requests whatever their length if the maximum is reserved, and 1,300, 163, 40 and 15 of 1,000, 8,000, 32,000 and 85,000 tokens in blocks', () => {
  const spec = MODELS['llama31-70b'];
  assert.equal(reservedGiB(spec), 40);
  assert.equal(fitCount(400, reservedGiB(spec)), 10);
  const rows = [[1000, 1300, '0.31', 8], [8000, 163, '2.44', 0], [32000, 40, '9.77', 0], [85000, 15, '25.94', 8]];
  for (const [tokens, fit, gib, waste] of rows) {
    assert.equal(fitCount(400, pagedGiB(spec, tokens)), fit, `${tokens} tokens`);
    assert.equal(pagedGiB(spec, tokens).toFixed(2), gib, `${tokens} tokens`);
    assert.equal(Math.ceil(tokens / 16) * 16 - tokens, waste);
  }
  assert.equal(Math.ceil(85000 / 16), 5313, '5,313 blocks, 85,008 slots');
  assert.equal(Math.round(40 * pagedGiB(spec, 85000)).toLocaleString('en-US'), '1,038', '40 at once would need 1,038 GiB');
  assert.equal((40 * pagedGiB(spec, 85000) / 400).toFixed(1), '2.6');
});

test('Change one thing: with 64 KV heads (no GQA) an 85,000-token request is 207.5 GiB and 1 fits; at 1 byte it is 103.8 GiB and 3 fit; GQA is 1 against 15', () => {
  const spec = MODELS['llama31-70b'];
  assert.equal(kvBytesPerToken(spec, { kvHeads: 64 }) / 1024, 2560);
  assert.equal(pagedGiB(spec, 85000, { kvHeads: 64 }).toFixed(1), '207.5');
  assert.equal(fitCount(400, pagedGiB(spec, 85000, { kvHeads: 64 })), 1);
  assert.equal(pagedGiB(spec, 85000, { kvHeads: 64, bytes: 1 }).toFixed(1), '103.8');
  assert.equal(fitCount(400, pagedGiB(spec, 85000, { kvHeads: 64, bytes: 1 })), 3);
  assert.equal(fitCount(400, pagedGiB(spec, 85000)), 15);
});

test('Section 7 scenarios: the MHA model with 80 layers and 64 KV heads at 128,000 tokens is about 335.5 GB per sequence, 8x less with 8 KV heads', () => {
  const mha = { layers: 80, kvHeads: 64, headDim: 128 };
  const bytes = kvBytesPerToken(mha) * 128000;
  assert.equal((bytes / 1e9).toFixed(1), '335.5');
  assert.equal((kvBytesPerToken({ ...mha, kvHeads: 8 }) * 128000 / 1e9).toFixed(1), '41.9');
  assert.equal(kvBytesPerToken({ ...mha, kvHeads: 8 }) * 8, kvBytesPerToken(mha));
  assert.equal(32768 - (30000 + 500), 2268, 'Scenario 1: the largest max_tokens for a 30,500-token input in a 32,768 window');
});
