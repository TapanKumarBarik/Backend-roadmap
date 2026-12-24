// The parameter count of a GPT-1 / GPT-2 style model from a few numbers, as the program of lesson 07 of track 03 (Section 2, `gpt_family_parameter_counts.py`) counts it:
// the token table (vocab x d), the position table (positions x d), `layers` blocks of 12 d^2 + 13 d each, and a final LayerNorm (2 d) when the model has one. The output layer
// reuses the token table, so it adds nothing; `tied: false` is the other design, with a separate output matrix, which none of the five checkpoints has.
// A block is: attention 4 d^2 + 4 d (four matrices with biases), the two-layer MLP 8 d^2 + 5 d (d to 4d and back, with biases), two LayerNorms 4 d.

/** The five models of the lesson. `file` is the count read from the published weight file; `paper` is the size the GPT-2 paper's Table 2 gives, in millions (null for GPT-1). */
export const PRESETS = {
  gpt1: { name: 'GPT-1 (openai-gpt)', layers: 12, width: 768, positions: 512, vocab: 40478, finalNorm: false, tied: true, file: 116534784, paper: null },
  gpt2s: { name: 'GPT-2 small', layers: 12, width: 768, positions: 1024, vocab: 50257, finalNorm: true, tied: true, file: 124439808, paper: 117 },
  gpt2m: { name: 'GPT-2 medium', layers: 24, width: 1024, positions: 1024, vocab: 50257, finalNorm: true, tied: true, file: 354823168, paper: 345 },
  gpt2l: { name: 'GPT-2 large', layers: 36, width: 1280, positions: 1024, vocab: 50257, finalNorm: true, tied: true, file: 774030080, paper: 762 },
  gpt2xl: { name: 'GPT-2 XL', layers: 48, width: 1600, positions: 1024, vocab: 50257, finalNorm: true, tied: true, file: 1557611200, paper: 1542 }
};
export const PRESET_KEYS = ['gpt1', 'gpt2s', 'gpt2m', 'gpt2l', 'gpt2xl'];

const SHAPE = ['layers', 'width', 'positions', 'vocab', 'finalNorm', 'tied'];

/** The parts of one block, which add up to 12 d^2 + 13 d. */
export function blockParts(d) {
  const attention = 4 * d * d + 4 * d;
  const mlp = 8 * d * d + 5 * d;
  const norms = 4 * d;
  return { attention, mlp, norms, total: attention + mlp + norms };
}

export const blockParams = (d) => 12 * d * d + 13 * d;

/** The lesson's `count`: embeddings, blocks and the optional final LayerNorm (plus an output matrix when it is not tied to the token table). */
export function count(cfg) {
  return parts(cfg).total;
}

/** The parts of the count. `tokens`, `positions`, `blocks`, `finalNorm` and `output` add up to `total`. */
export function parts(cfg) {
  const d = cfg.width;
  const tokens = cfg.vocab * d;
  const positions = cfg.positions * d;
  const blocks = cfg.layers * blockParams(d);
  const finalNorm = cfg.finalNorm ? 2 * d : 0;
  const output = cfg.tied ? 0 : cfg.vocab * d;
  const total = tokens + positions + blocks + finalNorm + output;
  return { tokens, positions, blocks, finalNorm, output, total, embeddingShare: tokens / total, block: blockParams(d) };
}

/** Part by part, what `cfg` has more than `base` (negative: fewer). The differences add up to the difference of the totals, whatever the two shapes. */
export function gap(cfg, base) {
  const a = parts(cfg);
  const b = parts(base);
  const diff = (k) => a[k] - b[k];
  return { tokens: diff('tokens'), positions: diff('positions'), blocks: diff('blocks'), finalNorm: diff('finalNorm'), output: diff('output'), total: a.total - b.total, sameBlocks: cfg.layers === base.layers && cfg.width === base.width };
}

/** The preset a configuration is, or null for one the reader made up. */
export function whichPreset(cfg) {
  return PRESET_KEYS.find((k) => SHAPE.every((s) => PRESETS[k][s] === cfg[s])) ?? null;
}

/** What the lesson's table prints for a preset: the formula, the weight file, the difference, the paper's number and file / paper. */
export function check(key) {
  const p = PRESETS[key];
  const formula = count(p);
  return { formula, file: p.file, diff: formula - p.file, paper: p.paper, ratio: p.paper ? p.file / (p.paper * 1e6) : null };
}

/** The lesson's split of the gap between GPT-2 small and GPT-1: the larger vocabulary, the longer context and the final LayerNorm. */
export function lessonGap() {
  const g = gap(PRESETS.gpt2s, PRESETS.gpt1);
  return { total: g.total, vocabulary: g.tokens, positions: g.positions, finalNorm: g.finalNorm, sum: g.tokens + g.positions + g.finalNorm };
}
