import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_X, MODELS, ffnParams, hiddenMemory, modelCounts, silu, swiglu, twoThirdsWidth } from './genaiSwiglu.js';

// The expected values are what the programs of lesson 12 printed (its second program in Section 4 and lab Step 2), pasted from their runs.

const r4 = (v) => v.map((t) => Math.round(t * 1e4) / 1e4);

test('Section 4 second program: x = (1, -1) gives gate (1, -1, -2), SiLU (0.7311, -0.2689, -0.2384), up (1, 1, -1), hidden (0.7311, -0.2689, 0.2384) and output (0.9695, -0.0305)', () => {
  const s = swiglu(LESSON_X);
  assert.deepEqual(s.gate, [1, -1, -2]);
  assert.deepEqual(r4(s.activated), [0.7311, -0.2689, -0.2384]);
  assert.deepEqual(s.up, [1, 1, -1]);
  assert.deepEqual(r4(s.hidden), [0.7311, -0.2689, 0.2384]);
  assert.deepEqual(r4(s.out), [0.9695, -0.0305]);
});

test('swapping the gate and up matrices (a loader mix-up) gives (1.2689, -0.1932) with no error', () => {
  const s = swiglu(LESSON_X, true);
  assert.deepEqual(r4(s.out), [1.2689, -0.1932]);
  assert.deepEqual(s.gate, [1, 1, -1], 'the swapped gate is the old up');
});

test('SiLU values of the lesson: SiLU(1) = 0.7311, SiLU(-1) = -0.2689, SiLU(3) = 2.858 and its dip is about -0.278', () => {
  assert.equal(silu(1).toFixed(4), '0.7311');
  assert.equal(silu(-1).toFixed(4), '-0.2689');
  assert.equal(silu(3).toFixed(3), '2.858');
  assert.equal(silu(0), 0);
  assert.ok(Math.abs(silu(-1.278) + 0.278) < 0.001);
});

test('Step 2: three matrices of width 2048 hold as many weights as two of width 3072 (4,718,592 at d = 768)', () => {
  assert.equal(twoThirdsWidth(3072), 2048);
  assert.equal(2 * 768 * 3072, 4718592);
  assert.equal(ffnParams(768, 2048, true, false), 4718592);
  assert.equal(ffnParams(768, 3072, false, false), 4718592);
});

test('Step 2: GPT-2 small FFN has 4,722,432 weights per layer with biases, attention 2,362,368, total 124,439,808, FFN share 45.5%', () => {
  const c = modelCounts(MODELS.gpt2);
  assert.equal(c.ffn, 4722432);
  assert.equal(c.attention, 2362368);
  assert.equal(c.total, 124439808);
  assert.equal((c.ffnShare * 100).toFixed(1), '45.5');
  assert.equal((c.attentionShare * 100).toFixed(1), '22.8');
});

test('Step 2: Llama 3 8B FFN has 176,160,768 weights per layer (three matrices of 58,720,256), attention 41,943,040, total 8,030,261,248, FFN share 70.2%, 3.5 times d', () => {
  const c = modelCounts(MODELS.llama8b);
  assert.equal(c.matrix, 58720256);
  assert.equal(c.matrices, 3);
  assert.equal(c.ffn, 176160768);
  assert.equal(c.attention, 41943040);
  assert.equal(c.total, 8030261248);
  assert.equal((c.ffnShare * 100).toFixed(1), '70.2');
  assert.equal((c.attentionShare * 100).toFixed(1), '16.7');
  assert.equal(MODELS.llama8b.dff / MODELS.llama8b.d, 3.5);
  assert.equal((2 * 4 * MODELS.llama8b.d / 3).toFixed(1), '10922.7');
});

test('changing the width or the number of matrices moves the counts the way the formulas say', () => {
  const llama = modelCounts(MODELS.llama8b, { dff: 10922 });
  assert.equal(llama.ffn, 3 * 4096 * 10922);
  const two = modelCounts(MODELS.llama8b, { gated: false });
  assert.equal(two.matrices, 2);
  assert.equal(two.ffn, 2 * 4096 * 14336, 'Llama has no biases');
  const gptGated = modelCounts(MODELS.gpt2, { gated: true });
  assert.equal(gptGated.ffn, 3 * 768 * 3072);
});

test('second program: one 16 x 4096 x d_ff tensor in 16 bits is 1.75 GiB for Llama 3 8B and 3.50 GiB for 70B; gate and up together 3.50 and 7.00; chunks of 512 give 0.44 and 0.88', () => {
  const m8 = hiddenMemory(14336);
  assert.equal(m8.bytes, 1879048192);
  assert.equal(m8.one.toFixed(2), '1.75');
  assert.equal(m8.pair.toFixed(2), '3.50');
  assert.equal(m8.chunked.toFixed(2), '0.44');
  const m70 = hiddenMemory(28672);
  assert.equal(m70.bytes, 3758096384);
  assert.equal(m70.one.toFixed(2), '3.50');
  assert.equal(m70.pair.toFixed(2), '7.00');
  assert.equal(m70.chunked.toFixed(2), '0.88');
});

test('the gated network treats each token alone: four tokens at once equal the same tokens one by one', () => {
  const tokens = [[1, -1], [2, 0.5], [-0.5, 3], [0, 1]];
  const once = tokens.map((t) => swiglu(t).out);
  const again = tokens.slice(0, 2).map((t) => swiglu(t).out).concat(tokens.slice(2).map((t) => swiglu(t).out));
  assert.deepEqual(once, again);
});
