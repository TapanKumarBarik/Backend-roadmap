// The six-category VRAM ledger of lesson 04 of track 05, as its Section 4 program computes it: weights, gradients, optimizer states and the KV cache in bytes for a model, a mode
// (serve or train with AdamW), a width of weight, a number of sequences and a context length. Activations and runtime overhead depend on the work and the runtime, so the ledger
// does not count them (the lesson prints them as "n/a", never zero).

export const MIB = 2 ** 20;
export const GIB = 2 ** 30;

/** Parameters and KV-cache bytes per token in 16 bits (2 for K and V x layers x key/value heads x head dimension x 2 bytes), from each model's config.json as the lesson lists them. */
export const MODELS = {
  smol135: { name: 'SmolLM2-135M', params: 134_515_008, kvPerToken: 2 * 30 * 3 * 64 * 2 },
  smol360: { name: 'SmolLM2-360M', params: 361_821_120, kvPerToken: 2 * 32 * 5 * 64 * 2 },
  llama8b: { name: 'Llama-3-8B', params: 8_030_261_248, kvPerToken: 2 * 32 * 8 * 128 * 2 }
};
export const MODEL_KEYS = ['smol135', 'smol360', 'llama8b'];

/** Bytes per weight the piece offers: 16-bit, 8-bit and 4-bit for serving; float32 and mixed precision (16-bit weights) for training. */
export const SERVE_WIDTHS = [2, 1, 0.5];
export const TRAIN_WIDTHS = [4, 2];

/** The two pools the lesson checks against: this laptop's 6,086 MiB and an 80 GiB card. */
export const CARDS = { laptop: 6086 * MIB, big: 80 * GIB };

/** The lesson's six scenarios, in its order. */
export const SCENARIOS = [
  { label: 'serve 360M 16x1024', model: 'smol360', mode: 'infer', bpw: 2, batch: 16, ctx: 1024 },
  { label: 'serve 8B bf16 1x4096', model: 'llama8b', mode: 'infer', bpw: 2, batch: 1, ctx: 4096 },
  { label: 'serve 8B 4bit 1x4096', model: 'llama8b', mode: 'infer', bpw: 0.5, batch: 1, ctx: 4096 },
  { label: 'serve 8B 4bit 16x4k', model: 'llama8b', mode: 'infer', bpw: 0.5, batch: 16, ctx: 4096 },
  { label: 'train 135M fp32', model: 'smol135', mode: 'train', bpw: 4, batch: 0, ctx: 0 },
  { label: 'train 8B mixed', model: 'llama8b', mode: 'train', bpw: 2, batch: 0, ctx: 0 }
];

/** Bytes in each counted category. Serving: weights and the cache. Training: float32 keeps weights + gradients + Adam m and v (4 + 4 + 4 + 4 bytes); mixed precision keeps 16-bit
 *  weights and gradients plus a float32 master copy and Adam m and v (2 + 2 + 12 bytes). */
export function ledger(modelKey, mode, bpw, batch, ctx) {
  const { params, kvPerToken } = MODELS[modelKey];
  const weights = params * bpw;
  if (mode === 'infer') return { weights, gradients: 0, optimizer: 0, kv: kvPerToken * batch * ctx };
  if (bpw === 4) return { weights, gradients: params * 4, optimizer: params * 8, kv: 0 };
  return { weights, gradients: params * 2, optimizer: params * 12, kv: 0 };
}

export const counted = (l) => l.weights + l.gradients + l.optimizer + l.kv;
export const fits = (l, cap) => counted(l) <= cap;

/** How many sequences of `ctx` tokens the cache could hold in what the weights leave free (serving only; no allowance for activations or overhead, so an upper bound). 0 when the weights alone do not fit. */
export function sequencesThatFit(modelKey, bpw, ctx, cap) {
  const { params, kvPerToken } = MODELS[modelKey];
  const free = cap - params * bpw;
  return free < 0 ? 0 : Math.floor(free / (kvPerToken * ctx));
}

/** The category that is largest in a ledger (ties go to the earlier one), which is the one to attack first. */
export function largest(l) {
  return ['weights', 'gradients', 'optimizer', 'kv'].reduce((best, k) => (l[k] > l[best] ? k : best), 'weights');
}
