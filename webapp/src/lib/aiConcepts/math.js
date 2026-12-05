// The arithmetic behind the small demos on /ai-concepts/ (webapp/src/tools/aiConcepts.js). Pure functions, so each number the page shows can be checked
// by a test and by hand.

/** Softmax of `logits` at `temperature` (above 0): the probabilities a model would sample from. Lower temperature sharpens, higher flattens. */
export function softmax(logits, temperature = 1) {
  const t = Math.max(temperature, 1e-6);
  const scaled = logits.map((x) => x / t);
  const top = Math.max(...scaled);
  const exps = scaled.map((x) => Math.exp(x - top));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((x) => x / sum);
}

/**
 * Splits `text` into the longest pieces found in `vocab` (a list of strings), left to right; a character no piece covers becomes a piece of its own.
 * This is the greedy matching a real tokenizer does at the end, with a toy vocabulary instead of a learned one.
 */
export function greedyTokens(text, vocab) {
  const pieces = [...vocab].sort((a, b) => b.length - a.length);
  const out = [];
  let i = 0;
  while (i < text.length) {
    const hit = pieces.find((p) => p && text.startsWith(p, i));
    const piece = hit || text[i];
    out.push({ text: piece, known: !!hit });
    i += piece.length;
  }
  return out;
}

/** Cosine similarity of two equal-length vectors: 1 for the same direction, 0 for unrelated, -1 for opposite. */
export function cosine(a, b) {
  let dot = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i += 1) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** The `count` points of `points` ({ id, v }) nearest to `v` by cosine similarity, best first, never `v`'s own id. */
export function nearest(v, points, count, selfId) {
  return points
    .filter((p) => p.id !== selfId)
    .map((p) => ({ id: p.id, score: cosine(v, p.v) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}

/** The weights of one weight matrix with `d` rows and `d` columns, in full and as a LoRA update of rank `r` (two strips: d x r and r x d). */
export function loraSize(d, r) {
  const full = d * d;
  const lora = 2 * d * r;
  return { full, lora, share: lora / full };
}

/** Bytes to store `params` weights at `bytesEach` (2 for 16-bit), in gigabytes (1 GB = 1e9 bytes, as the video and the papers use). */
export function weightsGb(params, bytesEach = 2) {
  return (params * bytesEach) / 1e9;
}

/** Connections to build by hand (every app with every tool) against with a shared standard (one adapter per app and one per tool). */
export function integrations(apps, tools) {
  return { custom: apps * tools, standard: apps + tools };
}

/**
 * The score a student expects from one question she is `p` sure of (a chance of 0 to 1 of being right): guessing earns 1 for a right answer and loses
 * `penalty` for a wrong one; leaving it blank earns 0. With no penalty, guessing is never worse than blank.
 */
export function guessValue(p, penalty) {
  return p - (1 - p) * penalty;
}

/** The chance of being right above which guessing beats leaving it blank, for a wrong-answer penalty (0 means any chance is worth a guess). */
export function guessBreakEven(penalty) {
  return penalty / (1 + penalty);
}

/** Chinchilla's rule of thumb: about 20 training tokens for every parameter, and about 6 floating-point operations for each parameter and token. */
export function computeOptimal(params) {
  const tokens = params * 20;
  return { tokens, flops: 6 * params * tokens };
}

/**
 * Fits a prompt into a context window. `parts` is [{ id, tokens, keep }] in the order they are sent; the part with `keep: false` that comes first is
 * the one dropped first when the total is over the window (the oldest chat history). Returns the total, whether it fits, and the tokens left over for the answer.
 */
export function contextFit(parts, windowTokens) {
  const total = parts.reduce((n, p) => n + p.tokens, 0);
  return { total, fits: total <= windowTokens, left: windowTokens - total, over: Math.max(0, total - windowTokens) };
}
