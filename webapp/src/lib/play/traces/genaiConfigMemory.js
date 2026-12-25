// The config-driven memory calculator of lesson 05 of track 05, as its Section 4 program computes it: parameters from the fields of a model's config.json (attention, a three-matrix
// gated MLP, RMSNorm; tied embeddings, Qwen-style attention biases and mixture-of-experts as options), weights at several widths, the KV cache, the training states of mixed-precision
// Adam (16 bytes per parameter), and how many sequences fit next to the weights. `head_dim` is hidden // heads, as the lesson's `Cfg` has it.

export const GIB = 2 ** 30;
export const MIB = 2 ** 20;

/** `files` is the weight size the repository states (bytes, 16-bit): metadata.total_size of the safetensors index, or the sum of the tensors in the header of a single file. */
export const MODELS = [
  { key: 'smol135', name: 'SmolLM2-135M', layers: 30, hidden: 576, heads: 9, kvHeads: 3, ffn: 1536, vocab: 49152, tied: true, qkvBias: false, experts: 1, topK: 1, files: 269_030_016 },
  { key: 'smol360', name: 'SmolLM2-360M', layers: 32, hidden: 960, heads: 15, kvHeads: 5, ffn: 2560, vocab: 49152, tied: true, qkvBias: false, experts: 1, topK: 1, files: 723_642_240 },
  { key: 'qwen05', name: 'Qwen2.5-0.5B', layers: 24, hidden: 896, heads: 14, kvHeads: 2, ffn: 4864, vocab: 151936, tied: true, qkvBias: true, experts: 1, topK: 1, files: 988_065_536 },
  { key: 'llama1b', name: 'Llama-3.2-1B', layers: 16, hidden: 2048, heads: 32, kvHeads: 8, ffn: 8192, vocab: 128256, tied: true, qkvBias: false, experts: 1, topK: 1, files: 2_471_628_800 },
  { key: 'llama2', name: 'Llama-2-7B', layers: 32, hidden: 4096, heads: 32, kvHeads: 32, ffn: 11008, vocab: 32000, tied: false, qkvBias: false, experts: 1, topK: 1, files: 13_476_839_424 },
  { key: 'mistral', name: 'Mistral-7B', layers: 32, hidden: 4096, heads: 32, kvHeads: 8, ffn: 14336, vocab: 32000, tied: false, qkvBias: false, experts: 1, topK: 1, files: 14_483_464_192 },
  { key: 'qwen7', name: 'Qwen2.5-7B', layers: 28, hidden: 3584, heads: 28, kvHeads: 4, ffn: 18944, vocab: 152064, tied: false, qkvBias: true, experts: 1, topK: 1, files: 15_231_233_024 },
  { key: 'llama3', name: 'Llama-3-8B', layers: 32, hidden: 4096, heads: 32, kvHeads: 8, ffn: 14336, vocab: 128256, tied: false, qkvBias: false, experts: 1, topK: 1, files: 16_060_522_496 },
  { key: 'llama70', name: 'Llama-3-70B', layers: 80, hidden: 8192, heads: 64, kvHeads: 8, ffn: 28672, vocab: 128256, tied: false, qkvBias: false, experts: 1, topK: 1, files: 141_107_412_992 },
  { key: 'mixtral', name: 'Mixtral-8x7B', layers: 32, hidden: 4096, heads: 32, kvHeads: 8, ffn: 14336, vocab: 32000, tied: false, qkvBias: false, experts: 8, topK: 2, files: 93_405_585_408 }
];
export const FIELDS = ['layers', 'hidden', 'heads', 'kvHeads', 'ffn', 'vocab', 'tied', 'qkvBias', 'experts', 'topK'];

/** The two memory pools of the lesson's table D: an 80 GiB card and this laptop's 6,086 MiB. */
export const CARDS = { big: 80 * GIB, laptop: 6086 * MIB };

/** A number with `d` decimals the way Python's f"{x:.{d}f}" writes it: where x lies exactly halfway between two outputs (0.125 to 2 places) Python rounds to the even digit and
 *  `toFixed` rounds up, so 4,096 x 32,768 / 2^30 is "0.12" in the lesson. Everything else is the same as `toFixed`. */
export function pyFixed(x, d) {
  const scale = 10 ** d;
  const scaled = x * 2 ** (d + 1); // an integer exactly when x is a multiple of 2^-(d+1), the only numbers that can be halfway cases
  if (Number.isInteger(scaled) && !Number.isInteger(x * scale)) {
    const lower = Math.floor(x * scale);
    return ((lower % 2 === 0 ? lower : lower + 1) / scale).toFixed(d);
  }
  return x.toFixed(d);
}

export const headDim = (c) => Math.floor(c.hidden / c.heads);

/** W_q, W_k, W_v and W_o of one layer, plus the bias vectors of q, k and v when the model has them. */
export function attentionParams(c) {
  const hd = headDim(c);
  let p = c.hidden * c.heads * hd + 2 * c.hidden * c.kvHeads * hd + c.heads * hd * c.hidden;
  if (c.qkvBias) p += c.heads * hd + 2 * c.kvHeads * hd;
  return p;
}

/** The count by part. `active` counts only the experts one token uses (top_k of them). The parts add up to `total`. */
export function parts(c, active = false) {
  const embed = c.vocab * c.hidden;
  const mlpPerLayer = 3 * c.hidden * c.ffn * (active ? c.topK : c.experts);
  const attention = c.layers * attentionParams(c);
  const mlp = c.layers * mlpPerLayer;
  const router = c.experts > 1 ? c.layers * c.hidden * c.experts : 0;
  const norms = c.layers * 2 * c.hidden + c.hidden;
  const output = c.tied ? 0 : embed;
  return { embed, output, attention, mlp, router, norms, total: embed + output + attention + mlp + router + norms };
}
export const paramCount = (c, active = false) => parts(c, active).total;

/** Key/value cache bytes for one token: 2 (K and V) x layers x key/value heads x head dimension x bytes per number. */
export const kvPerToken = (c, nbytes = 2) => 2 * c.layers * c.kvHeads * headDim(c) * nbytes;
/** How many times larger the cache would be with plain multi-head attention (a / g, floored as in the lesson). */
export const mhaFactor = (c) => Math.floor(Math.floor(2 * c.layers * c.heads * headDim(c) * 2) / kvPerToken(c));

/** Planning with the lesson's allowance: 16-bit weights, 16-bit cache, 20% of the weights as overhead. */
export function plan(c, users, ctx) {
  const weights = paramCount(c) * 2;
  const kv = kvPerToken(c) * ctx * users;
  const overhead = 0.2 * weights;
  return { weights, kv, overhead, total: 1.2 * weights + kv };
}

/** Sequences of `ctx` tokens that fit in `cap` bytes next to 16-bit weights times 1.2 (table D of the lesson; 0 when the weights do not fit). */
export function sequencesThatFit(c, cap, ctx) {
  const free = cap - paramCount(c) * 2 * 1.2;
  return Math.max(0, Math.floor(free / (kvPerToken(c) * ctx)));
}

/** The preset a configuration is, or null for a made-up one. */
export function whichPreset(c) {
  return MODELS.find((m) => FIELDS.every((f) => m[f] === c[f])) ?? null;
}
