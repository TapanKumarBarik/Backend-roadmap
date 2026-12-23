// The gated feed-forward network of lesson 12 (Transformer architecture track): the hand-checkable SwiGLU example of its Section 3 and second program, and the parameter and memory
// arithmetic of its lab Step 2 and second program. Pure functions; the weights are the lesson's small whole numbers.

export const W_GATE = [[1, 0, -1], [0, 1, 1]];
export const W_UP = [[2, 1, 0], [1, 0, 1]];
export const W_DOWN = [[1, 0], [0, 1], [1, 1]];
export const LESSON_X = [1, -1];

export const silu = (z) => z / (1 + Math.exp(-z));
export const matvec = (x, w) => w[0].map((_, j) => x.reduce((s, v, i) => s + v * w[i][j], 0));

/**
 * Every stage of one token through the gated network. With `swap` the loader mix-up of the lesson is made: the matrix stored as `up` is used as the gate and the other as the up
 * projection. Nothing fails; the numbers are wrong.
 *
 * @param {number[]} x
 * @param {boolean} [swap]
 */
export function swiglu(x, swap = false) {
  const gateMatrix = swap ? W_UP : W_GATE;
  const upMatrix = swap ? W_GATE : W_UP;
  const gate = matvec(x, gateMatrix);
  const activated = gate.map(silu);
  const up = matvec(x, upMatrix);
  const hidden = activated.map((g, i) => g * up[i]);
  return { x, gateMatrix, upMatrix, gate, activated, up, hidden, out: matvec(hidden, W_DOWN) };
}

// Counting, as the lesson's lab Step 2 does it. `attention`, `norms` and `embed` are what is left of a model besides its feed-forward networks.
export const MODELS = {
  gpt2: { name: 'GPT-2 small', d: 768, dff: 3072, layers: 12, gated: false, bias: true, attention: 768 * 3 * 768 + 3 * 768 + 768 * 768 + 768, norms: 2 * 2 * 768, embed: 50257 * 768 + 1024 * 768 + 2 * 768, dffRange: [768, 6144] },
  llama8b: { name: 'Llama 3 8B', d: 4096, dff: 14336, layers: 32, gated: true, bias: false, attention: 4096 * 4096 + 2 * 4096 * (8 * 128) + 4096 * 4096, norms: 2 * 4096, embed: 2 * 128256 * 4096 + 4096, dffRange: [2048, 28672] }
};

/** Weights of one feed-forward network: two matrices (and biases if any) or the three of the gated form. */
export function ffnParams(d, dff, gated, bias) {
  if (gated) return 3 * d * dff;
  return 2 * d * dff + (bias ? dff + d : 0);
}

/** Where a model's weights are with its feed-forward width (and the number of matrices) changed. */
export function modelCounts(model, { dff = model.dff, gated = model.gated } = {}) {
  const ffn = ffnParams(model.d, dff, gated, model.bias && !gated);
  const total = model.layers * (ffn + model.attention + model.norms) + model.embed;
  return { ffn, matrix: model.d * dff, matrices: gated ? 3 : 2, attention: model.attention, total, ffnShare: (model.layers * ffn) / total, attentionShare: (model.layers * model.attention) / total };
}

/** The lesson's "2/3 rule": the width at which three matrices hold as many weights as two matrices of width `dff` (2 x 3072 / 3 = 2048 for the lesson's example). */
export const twoThirdsWidth = (dff) => Math.floor((2 * dff) / 3);

/** Memory of one tensor of batch x positions x dff numbers in 16 bits (2 bytes), and of the gate and up tensors together, in GiB (lesson 12, second program). */
export function hiddenMemory(dff, batch = 16, positions = 4096) {
  const bytes = batch * positions * dff * 2;
  const gib = (n) => n / 2 ** 30;
  return { bytes, one: gib(bytes), pair: gib(2 * bytes), chunked: gib((2 * bytes * 512) / positions) };
}
