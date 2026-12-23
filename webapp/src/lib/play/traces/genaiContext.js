// The arithmetic of lesson 11 of track 01 (context windows): what fits in a window once the reply is reserved, which exchanges are dropped, the KV-cache bytes a request takes
// (with and without grouped-query attention, in blocks or with the maximum length reserved), and the attention work that grows with the square of the prompt against the
// matrix work that grows with the prompt. The model numbers are the lesson's, read from each model's config.json. The counts of tokens in a conversation are chosen by
// the reader (nothing here tokenizes text); the framing of each message is the Llama 3 template's, as in the lesson's Step 4.

export const GIB = 1024 ** 3;
export const BLOCK = 16;
export const MAX_MODEL_LEN = 131072;

/** The six models of the lesson's table: layers, query heads, KV heads, head dimension. */
export const MODELS = {
  'llama2-7b': { name: 'Llama-2-7B', attention: 'MHA', layers: 32, heads: 32, kvHeads: 32, headDim: 128 },
  'llama2-70b': { name: 'Llama-2-70B', attention: 'GQA', layers: 80, heads: 64, kvHeads: 8, headDim: 128 },
  'llama31-8b': { name: 'Llama-3.1-8B', attention: 'GQA', layers: 32, heads: 32, kvHeads: 8, headDim: 128 },
  'llama31-70b': { name: 'Llama-3.1-70B', attention: 'GQA', layers: 80, heads: 64, kvHeads: 8, headDim: 128 },
  'nemo-12b': { name: 'Mistral-NeMo-12B', attention: 'GQA', layers: 40, heads: 32, kvHeads: 8, headDim: 128 },
  'qwen25-72b': { name: 'Qwen2.5-72B', attention: 'GQA', layers: 80, heads: 64, kvHeads: 8, headDim: 128 }
};

/** Keys and values (the 2), for every layer, for every KV head. `kvHeads` and `bytes` (2 for FP16/BF16, 1 for FP8) can be changed to ask "what if". */
export const kvBytesPerToken = (spec, { kvHeads = spec.kvHeads, bytes = 2 } = {}) => 2 * spec.layers * kvHeads * spec.headDim * bytes;

/** GiB of KV cache for `seq` tokens, exactly. */
export const kvGiB = (spec, seq, options) => (kvBytesPerToken(spec, options) * seq) / GIB;

/** GiB when the cache is allocated in whole blocks of 16 tokens (PagedAttention): the last block may be partly empty. */
export const pagedGiB = (spec, seq, options) => (Math.ceil(seq / BLOCK) * BLOCK * kvBytesPerToken(spec, options)) / GIB;

/** GiB of the policy that reserves room for the longest allowed request for every request (a hypothetical policy, used for contrast). */
export const reservedGiB = (spec, options) => (MAX_MODEL_LEN * kvBytesPerToken(spec, options)) / GIB;

/** How many requests of `perRequestGiB` fit in `pool` GiB (rounded down; the epsilon keeps an exact fit from falling to the one below). */
export const fitCount = (pool, perRequestGiB) => Math.floor(pool / perRequestGiB + 1e-9);

/** Python's `f"{x:.2f}"` rounds an exact tie to the even digit (0.625 is 0.62, 0.5625 is 0.562 at 3 places); JavaScript's toFixed rounds it up. The lesson's tables are Python's. */
export function pyFixed(x, digits) {
  const scaled = x * 10 ** digits;
  const floor = Math.floor(scaled);
  if (Math.abs(scaled - floor - 0.5) < 1e-9) return ((floor % 2 === 0 ? floor : floor + 1) / 10 ** digits).toFixed(digits);
  return x.toFixed(digits);
}
export const fixed2 = (x) => pyFixed(x, 2);

/** Multiply-adds of one attention head in one layer on `n` tokens with head dimension `d`: 2dN^2, or 2d x N(N+1)/2 when each token sees only itself and the ones before it. */
export const attentionMadds = (n, d, causal = false) => (causal ? (2 * d * n * (n + 1)) / 2 : 2 * d * n * n);

/** Llama-3.1-70B, from its config.json: the layer's weights, the parameters of the model, and the work of one prompt of N tokens (matrix products and attention, FLOPs). */
export const LLAMA70 = { layers: 80, hidden: 8192, intermediate: 28672, vocab: 128256, qHeads: 64, kvHeads: 8, headDim: 128 };
export function llama70() {
  const { layers, hidden, intermediate, vocab, qHeads, kvHeads, headDim } = LLAMA70;
  const attentionWeights = 2 * hidden * hidden + 2 * hidden * kvHeads * headDim; // Q and O are hidden x hidden; K and V are hidden x (KV heads x head dim)
  const mlpWeights = 3 * hidden * intermediate; // gate, up and down projections
  const layerWeights = attentionWeights + mlpWeights;
  const parameters = layers * (layerWeights + 2 * hidden) + hidden + 2 * vocab * hidden; // + the norm weights and the input and output embeddings
  return { attentionWeights, mlpWeights, layerWeights, parameters, perTokenLinear: 2 * layers * layerWeights, perTokenSquare: 4 * layers * qHeads * headDim, crossover: layerWeights / (2 * qHeads * headDim) };
}

/** One prompt of `n` tokens: matrix work grows with n, attention with n squared (both in TFLOPs, operation counts and not seconds). */
export function promptWork(n) {
  const { perTokenLinear, perTokenSquare } = llama70();
  const linear = (perTokenLinear * n) / 1e12;
  const attention = (perTokenSquare * n * n) / 1e12;
  return { linear, attention, total: linear + attention, share: attention / (linear + attention) };
}

/** The Llama 3 template's framing, as in the lesson's Step 4: one start token, 5 tokens around every message, 4 for the open assistant header. */
export const FRAMING = { start: 1, perMessage: 5, generation: 4 };

/**
 * Fits a conversation into a window. `exchanges` is a list of `{ user, assistant }` content tokens, oldest first; `system` is the system message's tokens (0 for none), `question`
 * the new user message's, `reserve` the tokens kept for the answer. As in the lesson's fit(): the oldest exchange is dropped, one at a time, until the prompt plus the reserve fits.
 */
export function fitWindow({ window, reserve, system, exchanges, question }) {
  const prompt = (kept) => {
    const messages = (system > 0 ? 1 : 0) + 2 * kept.length + 1;
    const content = system + kept.reduce((s, e) => s + e.user + e.assistant, 0) + question;
    return FRAMING.start + FRAMING.perMessage * messages + FRAMING.generation + content;
  };
  const whole = prompt(exchanges);
  let from = 0;
  while (from < exchanges.length && prompt(exchanges.slice(from)) + reserve > window) from += 1;
  const kept = exchanges.slice(from);
  const promptKept = prompt(kept);
  return {
    whole,
    wholeFits: whole + reserve <= window,
    largestMaxTokens: window - whole,
    dropped: from,
    kept: kept.length,
    promptKept,
    total: promptKept + reserve,
    fits: promptKept + reserve <= window,
    perExchange: exchanges.length ? exchanges[0].user + exchanges[0].assistant + 2 * FRAMING.perMessage : null,
    exchangesAlone: exchanges.reduce((s, e) => s + e.user + e.assistant + 2 * FRAMING.perMessage, 0)
  };
}

/** The lesson's Step 4 conversation, in tokens counted with the real Llama 3 tokenizer: the system message 7, every question 25, every answer 31, the new question 10; 12 exchanges. */
export const LEASE = { window: 1024, reserve: 300, system: 7, user: 25, assistant: 31, question: 10, exchanges: 12 };
export const uniform = (n, user, assistant) => Array.from({ length: n }, () => ({ user, assistant }));
