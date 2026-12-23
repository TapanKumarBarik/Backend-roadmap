import { CORPORA, train } from './genaiBpe.js';

// The parameter count of a Llama-style model from its config, as lesson 08 of track 01 does it (its Section 5 program), plus the inverse the lesson derives in its lab Step 1 and the
// size of the toy corpus after k merges (lab Step 2). The two presets are the lesson's own: the fields are read from the models' config.json files, and the totals come out at
// the published 8.03B and 1.24B parameters. Moving the hidden size scales the rest of the body the way the preset does (see `configFor`); that is an assumption of the piece, not a
// published model.

export const PRESETS = {
  llama8b: { name: 'Llama 3 8B', hidden: 4096, layers: 32, heads: 32, kvHeads: 8, ffn: 14336, vocab: 128256, tied: false },
  llama1b: { name: 'Llama 3.2 1B', hidden: 2048, layers: 16, heads: 32, kvHeads: 8, ffn: 8192, vocab: 128256, tied: true }
};

/** A config from a preset with some fields changed. The feed-forward width follows the hidden size at the preset's ratio, to a multiple of 256 (3.5 for the 8B, 4 for the 1B). */
export function configFor(preset, { hidden = preset.hidden, layers = preset.layers, vocab = preset.vocab, tied = preset.tied } = {}) {
  const ffn = hidden === preset.hidden ? preset.ffn : Math.max(256, Math.round((hidden * preset.ffn) / preset.hidden / 256) * 256);
  return { ...preset, hidden, layers, vocab, tied, ffn };
}

/** Where the parameters are. Attention: q and o are hidden x hidden, k and v are hidden x (kv heads x head size); the MLP has three matrices; two norm vectors per layer and a last one. */
export function breakdown(cfg) {
  const headDim = cfg.hidden / cfg.heads;
  const attention = cfg.hidden * cfg.heads * headDim * 2 + cfg.hidden * cfg.kvHeads * headDim * 2;
  const mlp = 3 * cfg.hidden * cfg.ffn;
  const norms = 2 * cfg.hidden;
  const perLayer = attention + mlp + norms;
  const body = cfg.layers * perLayer + cfg.hidden;
  const embedding = cfg.vocab * cfg.hidden;
  const output = cfg.tied ? 0 : cfg.vocab * cfg.hidden;
  const vocabParams = embedding + output;
  const total = body + vocabParams;
  return { attention, mlp, norms, perLayer, body, embedding, output, vocabParams, total, share: vocabParams / total, bodyShare: body / total };
}

/** The largest vocabulary whose matrices stay within `maxShare` of all the weights, for a body of `body` parameters and hidden size `d` (lesson 08, lab Step 1). */
export function largestVocab(maxShare, tied, body, d) {
  const perEntry = d * (tied ? 1 : 2);
  return Math.floor((maxShare * body) / ((1 - maxShare) * perEntry));
}

/** The output matrix read once per generated token (lesson 08, Section 6): its size in fp16 and the time to read it at an assumed bandwidth in GB/s. */
export function readCost(vocab, d, bandwidthGBs) {
  const bytes = vocab * d * 2;
  return { bytes, ms: (bytes / (bandwidthGBs * 1e9)) * 1e3 };
}

/** The lesson's 102-word corpus, grown merge by merge (ties to the larger pair): vocabulary size, tokens in the corpus, the embedding table at d = 4096 in fp16 (KiB). */
export function toyCurve() {
  const run = train(CORPORA.paragraph.words, { tie: 'largest' });
  const base = run.base.length;
  const rows = [{ k: 0, vocab: base, tokens: run.initial.tokens }, ...run.steps.map((s) => ({ k: s.rank, vocab: base + s.rank, tokens: s.tokens }))];
  return rows.map((r) => ({ ...r, tableKiB: (r.vocab * 4096 * 2) / 1024, token: r.k ? run.steps[r.k - 1].token : null }));
}

/** The rows the lesson prints (0, 5, 10, 20, 40, 80, 120 merges and the last one), each with the tokens saved per entry added since the row before. */
export function lessonRows(curve = toyCurve()) {
  const ks = [0, 5, 10, 20, 40, 80, 120, curve.length - 1];
  return ks.map((k, i) => {
    const row = curve[k];
    const prev = i ? curve[ks[i - 1]] : null;
    return { ...row, gain: prev ? (prev.tokens - row.tokens) / (row.vocab - prev.vocab) : null };
  });
}
