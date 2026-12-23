import test from 'node:test';
import assert from 'node:assert/strict';
import { D, FF, HEADS, SIZES, blockFrames, blockParams, gelu, layerNorm, positions } from './genaiBlock.js';
import { mulberry32, normal } from './genaiRandom.js';

// The expected numbers were computed apart from this code, in Python with numpy and a Python copy of the seeded generator (same weights, same layout).
const near = (a, b, eps = 5e-5) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const nearRow = (row, want) => want.forEach((v, i) => near(row[i], v));

test('the seeded generator gives the numbers the Python copy gives', () => {
  const r = mulberry32(7);
  [0.011705, 0.061958, 0.976908].forEach((v) => near(r(), v, 5e-7));
  near(normal(mulberry32(7)), 0.14197, 5e-6);
});

test('seven frames, shapes (4,) then (4, 8) all the way, 2 heads of width 4, feed-forward 32', () => {
  const frames = blockFrames();
  assert.deepEqual(frames.map((f) => f.key), ['tokens', 'embed', 'position', 'attention', 'norm1', 'ffn', 'norm2']);
  assert.deepEqual(frames[0].shape, [4]);
  for (const f of frames.slice(1)) assert.deepEqual(f.shape, [4, D]);
  assert.equal(D / HEADS, 4);
  assert.deepEqual([frames[3].q.length, frames[3].q[0].length], [4, 8]);
  assert.deepEqual([frames[3].heads.length, frames[3].heads[0].weights.length, frames[3].heads[0].weights[0].length], [2, 4, 4]);
  assert.deepEqual([frames[5].hidden.length, frames[5].hidden[0].length], [4, FF]);
});

test('embedding rows, position vectors and the attention output match numpy', () => {
  const frames = blockFrames();
  nearRow(frames[1].tensors[0].rows[0], [0.142, -0.8643, -1.0064, 0.0709, -0.1605, 0.4302, -1.6882, -0.4474]);
  nearRow(frames[1].tensors[0].rows[3], [-0.5893, -0.5551, 0.3659, -0.9714, -0.4383, 0.8724, 1.3369, 0.5831]);
  nearRow(frames[2].tensors[0].rows[2], [2.3847, 0.8152, 2.015, 0.5939, 1.0641, 1.0483, -0.8576, 2.061]);
  nearRow(frames[3].tensors[0].rows[0], [0.2007, -0.5439, 0.0612, -0.2443, -0.1292, 0.4214, -0.1287, -0.7805]);
  nearRow(frames[3].tensors[0].rows[1], [0.1849, -2.2832, -0.7364, -1.0219, 1.7164, 1.0218, -0.2071, 0.1484]);
});

test('the block output matches numpy', () => {
  const out = blockFrames()[6].tensors[0].rows;
  nearRow(out[0], [1.1503, -0.1699, -0.5451, -0.1129, -0.1558, 1.4214, -2.0253, 0.4374]);
  nearRow(out[3], [-0.7985, -2.0632, 1.0211, -0.1954, 0.2225, 0.6725, 1.2309, -0.0898]);
  nearRow(blockFrames()[4].tensors[0].rows[1], [-0.2701, -1.5272, -0.613, -0.0878, 1.2555, 1.855, -0.3628, -0.2496]);
  nearRow(blockFrames()[5].tensors[0].rows[3], [0.0588, -1.0933, 1.0516, 0.008, 0.8272, -0.2095, 0.6831, -1.322]);
});

test('with the causal mask head 1 gives row 4 (0.0593, 0.14, 0.1203, 0.6805) and the words to the right get weight 0; without it row 1 sees all four', () => {
  const masked = blockFrames({ causal: true })[3].heads[0].weights;
  nearRow(masked[3], [0.0593, 0.14, 0.1203, 0.6805]);
  nearRow(masked[1], [0.4081, 0.5919, 0, 0]);
  assert.deepEqual(masked[0], [1, 0, 0, 0]);
  const open = blockFrames({ causal: false })[3].heads[0].weights;
  nearRow(open[0], [0.0637, 0.1407, 0.3298, 0.4658]);
  nearRow(open[3], masked[3], 1e-12); // the last word sees everyone either way
  const second = blockFrames()[3].heads[1].weights;
  nearRow(second[2], [0.1785, 0.4994, 0.322, 0]);
});

test('softmax rows add to 1, and each normalised row has mean 0 and variance 1', () => {
  for (const causal of [true, false]) {
    for (const head of blockFrames({ causal })[3].heads) for (const row of head.weights) near(row.reduce((a, b) => a + b, 0), 1, 1e-12);
  }
  for (const f of [4, 6].map((i) => blockFrames()[i])) {
    for (const row of f.tensors[0].rows) {
      const mean = row.reduce((a, b) => a + b, 0) / 8;
      const variance = row.reduce((a, b) => a + (b - mean) ** 2, 0) / 8;
      near(mean, 0, 1e-12);
      near(variance, 1, 1e-4);
    }
  }
  assert.deepEqual(layerNorm([[2, 2, 2, 2]])[0], [0, 0, 0, 0]);
});

test('position vector 0 is sin 0 and cos 0 alternating; gelu(0) = 0 and gelu(3) is almost 3', () => {
  assert.deepEqual(positions(1, 4)[0], [0, 1, 0, 1]);
  near(positions(2, 8)[1][0], Math.sin(1), 1e-12);
  assert.equal(gelu(0), 0);
  near(gelu(3), 2.99636, 1e-4);
});

test('parameters of the toy block: 288 + 552 + 32 = 872', () => {
  const p = blockParams(8, 32, 2);
  assert.deepEqual([p.attention, p.feedForward, p.norms, p.total, p.headSize], [288, 552, 32, 872, 4]);
});

test('GPT-2 small: 7,087,872 per block, and 12 blocks + embeddings + final norm = 124,439,808, the published total', () => {
  const p = blockParams(768, 3072, 12);
  assert.deepEqual([p.attention, p.feedForward, p.norms, p.total], [2362368, 4722432, 3072, 7087872]);
  assert.equal(12 * p.total + 50257 * 768 + 1024 * 768 + 2 * 768, 124439808);
});

test('GPT-2 XL: 30,740,800 per block, 48 blocks + embeddings + final norm = 1,557,611,200; the number of heads is not in the count', () => {
  const p = blockParams(1600, 6400, 25);
  assert.equal(p.total, 30740800);
  assert.equal(48 * p.total + 50257 * 1600 + 1024 * 1600 + 2 * 1600, 1557611200);
  assert.equal(blockParams(768, 3072, 12).total, blockParams(768, 3072, 6).total);
  assert.equal(blockParams(768, 3072, 7).valid, false);
  assert.deepEqual(SIZES.map((s) => s.id), ['toy', 'gpt2', 'gpt2xl']);
});
