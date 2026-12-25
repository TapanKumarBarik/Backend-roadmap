// The numbers of lesson 12 of the training track (LoRA), computed the way its programs lora_counts.py and lora_memory.py compute them: the shapes of the seven matrices one
// decoder block can adapt, the numbers in an adapter of rank r (r x (d_in + d_out) per matrix per layer), and the static training memory (weights, gradients and optimizer
// state; activations are not included) with the lesson's accounting written as constants. Pure functions, no DOM. genaiLoraSize.test.js pins them to the lesson's printed output.

export const GB = 1e9;
export const MATRICES = ['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'];
export const TARGET_SETS = {
  qv: ['q_proj', 'v_proj'],
  attention: ['q_proj', 'k_proj', 'v_proj', 'o_proj'],
  all: MATRICES
};

// config.json of the two models, as in the lesson (qkvBias and tied only matter for the parameter total of Section 4's lora_memory.py)
export const MODELS = {
  qwen: { name: 'Qwen2.5-0.5B', hidden: 896, heads: 14, kvHeads: 2, ffn: 4864, layers: 24, vocab: 151936, qkvBias: true, tied: true },
  llama: { name: 'Llama-3-8B', hidden: 4096, heads: 32, kvHeads: 8, ffn: 14336, layers: 32, vocab: 128256, qkvBias: false, tied: false }
};

/** [d_in, d_out] of each of the seven matrices of one block (the key and value projections are narrower when there are fewer key/value heads than heads). */
export function shapes(c) {
  const kv = c.kvHeads * Math.floor(c.hidden / c.heads);
  return {
    q_proj: [c.hidden, c.hidden], k_proj: [c.hidden, kv], v_proj: [c.hidden, kv], o_proj: [c.hidden, c.hidden],
    gate_proj: [c.hidden, c.ffn], up_proj: [c.hidden, c.ffn], down_proj: [c.ffn, c.hidden]
  };
}

/** The numbers in the adapter of one matrix of one layer: A is r x d_in and B is d_out x r. */
export const perMatrix = (c, name, r) => { const [i, o] = shapes(c)[name]; return r * (i + o); };

/** The numbers in an adapter: every adapted matrix of every layer. */
export function adapterParams(c, targets, r) {
  return c.layers * targets.reduce((s, t) => s + perMatrix(c, t, r), 0);
}

/** What one more unit of rank adds to the adapter. */
export const perRank = (c, targets) => adapterParams(c, targets, 1);

/** The weights of the seven matrices in every block (no biases, norms or embeddings). */
export function blockMatrixParams(c) {
  return c.layers * Object.values(shapes(c)).reduce((s, [i, o]) => s + i * o, 0);
}

/** The parameter total of the whole model, derived from its config the way lora_memory.py does. */
export function totalParams(c) {
  const kv = c.kvHeads * Math.floor(c.hidden / c.heads);
  let block = 2 * c.hidden * c.hidden + 2 * c.hidden * kv + 3 * c.hidden * c.ffn + 2 * c.hidden;
  if (c.qkvBias) block += c.hidden + 2 * kv;
  return c.vocab * c.hidden * (c.tied ? 1 : 2) + c.layers * block + c.hidden;
}

// The lesson's accounting, bytes per parameter. Full fine-tuning: 16-bit weight, 16-bit gradient, 32-bit master copy, two 32-bit Adam moments.
// LoRA: a frozen 16-bit base, and for each adapter number a 32-bit weight, a 32-bit gradient and two 32-bit Adam moments.
export const FULL_BYTES = { weight: 2, grad: 2, master: 4, adam: 8 };
export const LORA_BYTES = { base: 2, adapter: 4, grad: 4, adam: 8 };

export const fullBytes = (n) => n * (FULL_BYTES.weight + FULL_BYTES.grad + FULL_BYTES.master + FULL_BYTES.adam);
export const loraBytes = (n, a) => n * LORA_BYTES.base + a * (LORA_BYTES.adapter + LORA_BYTES.grad + LORA_BYTES.adam);

/** Everything the piece shows for a model, a set of adapted matrices and a rank. `targets` is a list of matrix names. */
export function size(modelKey, targets, r) {
  const c = MODELS[modelKey];
  const names = MATRICES.filter((m) => targets.includes(m));
  const adapter = adapterParams(c, names, r);
  const total = totalParams(c);
  const block = blockMatrixParams(c);
  const full = fullBytes(total);
  const lora = loraBytes(total, adapter);
  return {
    model: c, targets: names, r, adapter, total, block,
    pctOfBlock: (100 * adapter) / block, pctOfTotal: (100 * adapter) / total,
    fileMB: (2 * adapter) / 1e6, perRank: perRank(c, names),
    rows: names.map((m) => ({ name: m, dIn: shapes(c)[m][0], dOut: shapes(c)[m][1], each: perMatrix(c, m, r), all: c.layers * perMatrix(c, m, r) })),
    oneBlock: names.reduce((s, m) => s + perMatrix(c, m, r), 0),
    fullGB: full / GB, loraGB: lora / GB, baseGB: (2 * total) / GB, adapterStateGB: (adapter * 16) / GB, ratio: full / lora
  };
}
