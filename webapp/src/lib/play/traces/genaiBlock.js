import { mulberry32, normal } from './genaiRandom.js';

// One transformer block (the original post-norm layout: attention, add and normalise, feed-forward, add and normalise) run on four tokens with d_model 8, two heads and a
// feed-forward width of 32. The weights are RANDOM, from a fixed seed, not trained: so the numbers are real arithmetic on a block that has learnt nothing. What the piece
// is for is the shapes, the order of the steps and the parameter count, which are the same for a trained block of the same size.

export const SEED = 7;
export const D = 8;
export const HEADS = 2;
export const FF = 32;
export const TOKENS = ['The', 'cat', 'sat', 'on'];
export const VOCAB = ['The', 'cat', 'sat', 'on', 'the', 'mat'];
export const IDS = [0, 1, 2, 3];
const EPS = 1e-5;

const matrix = (random, r, c, std) => Array.from({ length: r }, () => Array.from({ length: c }, () => normal(random, std)));
const matmul = (a, b) => a.map((row) => b[0].map((_, j) => row.reduce((sum, x, k) => sum + x * b[k][j], 0)));
const add = (a, b) => a.map((row, i) => row.map((x, j) => x + b[i][j]));
const transpose = (a) => a[0].map((_, j) => a.map((row) => row[j]));
const colsOf = (a, from, to) => a.map((row) => row.slice(from, to));

/** The weights: the embedding table and the six matrices of the block, drawn in this fixed order from one seeded generator. Biases start at 0 and the norm layers at scale 1, shift 0. */
export function weights(d = D, ff = FF, seed = SEED) {
  const random = mulberry32(seed);
  const embed = matrix(random, VOCAB.length, d, 1);
  const s = 1 / Math.sqrt(d);
  return { embed, wq: matrix(random, d, d, s), wk: matrix(random, d, d, s), wv: matrix(random, d, d, s), wo: matrix(random, d, d, s), w1: matrix(random, d, ff, s), w2: matrix(random, ff, d, 1 / Math.sqrt(ff)) };
}

/** Sinusoidal position vectors, as in the original paper: sin on the even columns, cos on the odd ones, with wavelengths from 2 pi to 10000 * 2 pi. */
export function positions(n, d) {
  return Array.from({ length: n }, (_, pos) => Array.from({ length: d }, (_, c) => {
    const angle = pos / (10000 ** ((2 * Math.floor(c / 2)) / d));
    return c % 2 === 0 ? Math.sin(angle) : Math.cos(angle);
  }));
}

/** Each row shifted to mean 0 and scaled to variance 1 (LayerNorm with scale 1 and shift 0). */
export const layerNorm = (a) => a.map((row) => {
  const mean = row.reduce((x, y) => x + y, 0) / row.length;
  const variance = row.reduce((x, y) => x + (y - mean) ** 2, 0) / row.length;
  return row.map((x) => (x - mean) / Math.sqrt(variance + EPS));
});

/** GELU, the tanh form used by GPT-2. */
export const gelu = (x) => 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3)));

/** Row-wise softmax; a masked entry (-Infinity) gets weight 0. */
export function softmaxRows(a) {
  return a.map((row) => {
    const peak = Math.max(...row);
    const exps = row.map((x) => Math.exp(x - peak));
    const total = exps.reduce((x, y) => x + y, 0);
    return exps.map((e) => e / total);
  });
}

/**
 * The seven frames of the walk. Each has a title key, the tensors it shows (name, shape, rows) and, for attention, the per-head weights. `causal` hides the words to the
 * right (a decoder, as in GPT); without it every word sees every word (an encoder, as in BERT).
 */
export function blockFrames({ causal = true } = {}) {
  const w = weights();
  const n = IDS.length;
  const dh = D / HEADS;
  const frames = [];

  frames.push({ key: 'tokens', shape: [n], ids: IDS, tensors: [] });

  const embedded = IDS.map((id) => w.embed[id].slice());
  frames.push({ key: 'embed', shape: [n, D], tensors: [{ name: 'x', rows: embedded }] });

  const withPos = add(embedded, positions(n, D));
  frames.push({ key: 'position', shape: [n, D], tensors: [{ name: 'x + position', rows: withPos }], positions: positions(n, D) });

  const q = matmul(withPos, w.wq);
  const k = matmul(withPos, w.wk);
  const v = matmul(withPos, w.wv);
  const heads = [];
  for (let h = 0; h < HEADS; h += 1) {
    const qh = colsOf(q, h * dh, (h + 1) * dh);
    const kh = colsOf(k, h * dh, (h + 1) * dh);
    const vh = colsOf(v, h * dh, (h + 1) * dh);
    const raw = matmul(qh, transpose(kh)).map((row) => row.map((x) => x / Math.sqrt(dh)));
    const masked = raw.map((row, i) => row.map((x, j) => (causal && j > i ? -Infinity : x)));
    const weight = softmaxRows(masked);
    heads.push({ scores: raw, weights: weight, context: matmul(weight, vh) });
  }
  const concat = heads[0].context.map((row, i) => row.concat(heads[1].context[i]));
  const attention = matmul(concat, w.wo);
  frames.push({ key: 'attention', shape: [n, D], tensors: [{ name: 'attention output', rows: attention }], q, k, v, heads, concat, causal });

  const sum1 = add(withPos, attention);
  const norm1 = layerNorm(sum1);
  frames.push({ key: 'norm1', shape: [n, D], tensors: [{ name: 'after add and norm', rows: norm1 }], sum: sum1 });

  const hidden = matmul(norm1, w.w1);
  const activated = hidden.map((row) => row.map(gelu));
  const ffnOut = matmul(activated, w.w2);
  frames.push({ key: 'ffn', shape: [n, D], tensors: [{ name: 'feed-forward output', rows: ffnOut }], hidden, activated });

  const sum2 = add(norm1, ffnOut);
  const norm2 = layerNorm(sum2);
  frames.push({ key: 'norm2', shape: [n, D], tensors: [{ name: 'block output', rows: norm2 }], sum: sum2 });
  return frames;
}

/**
 * The parameters of one block with biases (as GPT-2 and BERT have them): four d x d attention matrices (query, key, value, output) with a bias of d each; two feed-forward
 * matrices (d x ff and ff x d) with biases of ff and d; two norm layers with a scale and a shift of d each. The number of heads is not in the formula: it splits d, it does
 * not add to it.
 */
export function blockParams(d, ff, heads) {
  const attention = 4 * d * d + 4 * d;
  const feedForward = 2 * d * ff + ff + d;
  const norms = 2 * 2 * d;
  return { attention, feedForward, norms, total: attention + feedForward + norms, headSize: d / heads, valid: Number.isInteger(d / heads) && heads >= 1, perHeadProjection: 3 * d * (d / heads) };
}

/** The sizes of real models that use this block layout (all from their published configs). */
export const SIZES = [
  { id: 'toy', d: 8, heads: 2, ff: 32, layers: null },
  { id: 'gpt2', d: 768, heads: 12, ff: 3072, layers: 12 },
  { id: 'gpt2xl', d: 1600, heads: 25, ff: 6400, layers: 48 }
];

