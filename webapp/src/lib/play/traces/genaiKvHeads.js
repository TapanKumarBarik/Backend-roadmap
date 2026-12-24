// The attention weights and the key-value cache of a model from its head counts, as lesson 08 of track 02 counts them (its "Going deeper" program and its Step A).
// hidden = query heads x head size; W_Q and W_O are hidden x hidden, W_K and W_V are hidden x (key/value heads x head size); no biases. The cache holds one key and one value
// vector per key/value head per layer for every token, 2 bytes per number in 16-bit.

export const PRESETS = {
  llama8b: { name: 'Llama 3 8B', layers: 32, heads: 32, kvHeads: 8, headDim: 128 },
  gpt2: { name: 'GPT-2 small', layers: 12, heads: 12, kvHeads: 12, headDim: 64 }
};

export const QUERY_HEADS = [8, 12, 16, 32, 40, 64];
export const HEAD_SIZES = [64, 96, 128, 256];
export const BYTES = 2;
/** The context lengths of the slider: 512 tokens doubled up to 262,144. */
export const CONTEXTS = Array.from({ length: 10 }, (_, i) => 512 * 2 ** i);
export const GIB = 2 ** 30;

/** The key/value head counts a query-head count allows: the ones that divide it (each key/value head serves heads / kvHeads query heads). */
export const divisors = (n) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0);

/** 'MHA' (one key/value head per query head), 'MQA' (one for all) or 'GQA' (in between); null when the count does not divide the query heads. */
export function kind(heads, kvHeads) {
  if (!Number.isInteger(kvHeads) || kvHeads < 1 || kvHeads > heads || heads % kvHeads !== 0) return null;
  if (kvHeads === heads) return 'MHA';
  return kvHeads === 1 ? 'MQA' : 'GQA';
}

export const hiddenSize = (cfg) => cfg.heads * cfg.headDim;

/** The four projections of one block: W_Q, W_K, W_V, W_O. */
export function attentionParams(cfg) {
  const hidden = hiddenSize(cfg);
  const kvWidth = cfg.kvHeads * cfg.headDim;
  const q = hidden * hidden;
  const k = hidden * kvWidth;
  return { q, k, v: k, o: q, block: 2 * q + 2 * k, all: cfg.layers * (2 * q + 2 * k) };
}

/** Bytes of keys and values one token leaves behind, over every layer. */
export const kvBytesPerToken = (cfg, bytes = BYTES) => 2 * cfg.layers * cfg.kvHeads * cfg.headDim * bytes;

export const kvBytes = (cfg, tokens, bytes = BYTES) => kvBytesPerToken(cfg, bytes) * tokens;

/** The same model with one key/value head per query head: what the cache and the weights would be without sharing. */
export const asMha = (cfg) => ({ ...cfg, kvHeads: cfg.heads });

/** Everything the piece shows for one configuration. */
export function summary(cfg, tokens) {
  const params = attentionParams(cfg);
  const mha = asMha(cfg);
  const mhaParams = attentionParams(mha);
  const perToken = kvBytesPerToken(cfg);
  const mhaPerToken = kvBytesPerToken(mha);
  return {
    kind: kind(cfg.heads, cfg.kvHeads),
    hidden: hiddenSize(cfg),
    group: cfg.heads / cfg.kvHeads,
    params,
    paramsRemoved: mhaParams.block - params.block,
    paramsRemovedShare: (mhaParams.block - params.block) / mhaParams.block,
    perToken,
    perSequence: perToken * tokens,
    sequenceGiB: (perToken * tokens) / GIB,
    shareOfMha: perToken / mhaPerToken,
    mhaPerToken
  };
}

/** One row per allowed key/value head count: the table of the lesson (32, 8, 4, 1 for Llama 3 8B, and the ones between). */
export function table(cfg, tokens) {
  return divisors(cfg.heads).reverse().map((kvHeads) => {
    const c = { ...cfg, kvHeads };
    const s = summary(c, tokens);
    return { kvHeads, kind: s.kind, blockParams: s.params.block, perToken: s.perToken, sequenceGiB: s.sequenceGiB, shareOfMha: s.shareOfMha };
  });
}

/** How many sequences of `tokens` tokens fit in a cache budget of `gib` GiB (an assumed budget: the piece does not know a real GPU's free memory). */
export const sequencesThatFit = (cfg, tokens, gib) => Math.floor((gib * GIB) / kvBytes(cfg, tokens));

/** Bytes with the unit the lesson uses (binary, 1 GiB = 2^30): GiB from 64 MiB up, so 0.125 and 0.281 GiB read as the lesson prints them. */
export function bytesText(n) {
  if (n >= 2 ** 26) return `${(n / GIB).toFixed(3)} GiB`;
  if (n >= 2 ** 20) return `${(n / 2 ** 20).toFixed(2)} MiB`;
  if (n >= 1024) return `${(n / 1024).toFixed(2)} KiB`;
  return `${n} bytes`;
}
