// Lesson 10 of the GPU track (model and tensor parallelism): Program 1's MLP split over P simulated GPUs (A cut by columns and B by rows, or A cut the wrong way, by rows), Program 3's
// communication for real shapes, Program 4's model states per GPU, and lesson's `tp_check.py` divisibility test. The random numbers are CPython's, so `mlpSplit(P, 'columns')`
// repeats the lesson's own program (random.seed(0), d = 8, inner size 32, 5 tokens) and the wrong cut is off by the 3.55 it prints.
import { pyRandom } from './genaiPyRandom.js';

export const DEGREES = [1, 2, 4, 8];
export const MODELS = {
  mistral: { name: 'Mistral-7B-v0.1', hidden: 4096, layers: 32, heads: 32, kvHeads: 8, inner: 14336, vocab: 32000 },
  qwen: { name: 'Qwen2.5-7B', hidden: 3584, layers: 28, heads: 28, kvHeads: 4, inner: 18944, vocab: 152064 },
  pythia: { name: 'Pythia-160M', hidden: null, layers: null, heads: 12, kvHeads: 12, inner: 3072, vocab: 50304 }
};
export const LINKS = { nvlink: { name: 'NVLink', gbps: 600 }, pcie: { name: 'PCIe Gen4', gbps: 64 } };
export const TOKENS = 8192;
export const GIB = 2 ** 30;
export const MIB = 2 ** 20;

/** erf by the series exp(-x^2) * 2/sqrt(pi) * sum 2^n x^(2n+1) / (1 * 3 * ... * (2n+1)): every term is positive, so there is no cancellation. */
export function erf(x) {
  const a = Math.abs(x);
  if (a > 6) return Math.sign(x);
  let term = a;
  let sum = a;
  for (let n = 1; n < 200; n += 1) {
    term *= (2 * a * a) / (2 * n + 1);
    sum += term;
    if (term < sum * 1e-18) break;
  }
  return Math.sign(x) * (2 / Math.sqrt(Math.PI)) * Math.exp(-a * a) * sum;
}
export const gelu = (v) => 0.5 * v * (1 + erf(v / Math.sqrt(2)));

/** Python 3.12+'s sum() of floats: Neumaier compensated, so the last digit of a total is the one the lesson's program printed. */
function pySum(values) {
  let total = 0;
  let c = 0;
  for (const x of values) {
    const t = total + x;
    c += Math.abs(total) >= Math.abs(x) ? (total - t) + x : (x - t) + total;
    total = t;
  }
  return c && Number.isFinite(c) ? total + c : total;
}
const matmul = (X, W) => X.map((r) => W[0].map((_, j) => pySum(r.map((v, k) => v * W[k][j]))));
const apply = (M, f) => M.map((r) => r.map(f));
const add = (...Ms) => Ms[0].map((r, i) => r.map((_, j) => pySum(Ms.map((M) => M[i][j]))));
const D = 8;
const H = 32;
const ROWS = 5;

let cached = null;
function lessonMatrices() {
  if (cached) return cached;
  const rng = pyRandom(0);
  const X = Array.from({ length: ROWS }, () => Array.from({ length: D }, () => rng.gauss(0, 1)));
  const A = Array.from({ length: D }, () => Array.from({ length: H }, () => rng.gauss(0, 0.5)));
  const B = Array.from({ length: H }, () => Array.from({ length: D }, () => rng.gauss(0, 0.5)));
  cached = { X, A, B, dense: matmul(apply(matmul(X, A), gelu), B) };
  return cached;
}
const maxDiff = (M, ref) => Math.max(...M.flatMap((r, i) => r.map((v, j) => Math.abs(v - ref[i][j]))));

/** Program 1: the MLP y = GeLU(x A) B run on P simulated GPUs. 'columns' is Megatron's cut (A by columns, B by the matching rows, one sum at the end); 'rows' cuts A by rows and GeLUs partial sums. */
export function mlpSplit(P, cut) {
  const { X, A, B, dense } = lessonMatrices();
  const partial = [];
  if (cut === 'columns') {
    const w = H / P;
    for (let p = 0; p < P; p += 1) partial.push(matmul(apply(matmul(X, A.map((r) => r.slice(p * w, (p + 1) * w))), gelu), B.slice(p * w, (p + 1) * w)));
  } else {
    const w = D / P;
    for (let p = 0; p < P; p += 1) partial.push(matmul(apply(matmul(X.map((r) => r.slice(p * w, (p + 1) * w)), A.slice(p * w, (p + 1) * w)), gelu), B));
  }
  return { cut, P, error: maxDiff(add(...partial), dense), reduces: cut === 'columns' ? 1 : 2 };
}

/** The real-size block of Program 1's last table: d = 4096, inner size 16384, BF16, a micro-batch of `tokens` tokens. */
export function blockSize(P, tokens = TOKENS) {
  const weights = (2 * 4096 * 16384) / P;
  return { P, weights, weightsMiB: (weights * 2) / MIB, payloadMiB: (tokens * 4096 * 2) / MIB };
}

/** Program 3: four all-reduces per layer on a (tokens x hidden) tensor in BF16, a ring sending 2 (P - 1) / P of it per GPU; times are ceilings at the listed link rates. */
export function commCost(model, P, tokens = TOKENS) {
  const m = MODELS[model];
  if (!m.hidden) return null; // the lesson read only the head, inner-size and vocabulary counts of this model
  const tensor = tokens * m.hidden * 2;
  const perLayer = P > 1 ? 4 * 2 * ((P - 1) / P) * tensor : 0;
  const step = perLayer * m.layers;
  const ms = (link) => (step / (LINKS[link].gbps * 1e9)) * 1e3;
  return { tensorMiB: tensor / MIB, perLayerMiB: perLayer / MIB, stepGB: step / 1e9, nvlinkMs: ms('nvlink'), pcieMs: ms('pcie'), allReduces: 4 * m.layers };
}

/** The data-parallel gradient all-reduce of the same 7.24-billion-parameter model, BF16 gradients, once per optimiser step (the lesson's last line of Program 3). */
export const dataParallelGB = (P, params = 7_241_732_096) => (2 * ((P - 1) / P) * params * 2) / 1e9;

/** Program 4, table 1: model states at 16 bytes a parameter under tensor parallelism of degree P, in GiB. */
export const SIZES = { mistral: { name: 'Mistral-7B', params: 7_241_732_096 }, b13: { name: '13B', params: 13e9 }, b70: { name: '70B', params: 70e9 } };
export const statesGiB = (size, P) => (SIZES[size].params * 16) / P / GIB;
export const fitsAt = (size) => DEGREES.find((P) => statesGiB(size, P) < 80) ?? null;

/** tp_check.py: which of heads, key/value heads, MLP inner size and vocabulary do not divide by P. */
export function divides(model, P) {
  const m = MODELS[model];
  const fields = [['heads', m.heads], ['kv heads', m.kvHeads], ['mlp inner', m.inner], ['vocab', m.vocab]];
  return { fields, bad: fields.filter(([, v]) => v % P !== 0).map(([k, v]) => ({ field: k, value: v, quotient: v / P })) };
}
