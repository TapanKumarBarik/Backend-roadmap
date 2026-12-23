import { mulberry32 } from './genaiRandom.js';

// The last step of generation: scores (logits) over a vocabulary become probabilities, are reshaped by temperature, cut by top-k and top-p, renormalised, and one token is drawn.
// The order is the one of the decoding engine in lesson 08 and of Hugging Face transformers' processors (temperature, then top-k, then top-p); the first table is the 8-token
// table of lesson 16 of track 01 (Step 2 there), so the numbers agree with it. The logits are typed in: a real model has 100,000 of them and computes them from the prompt.

export const TABLES = {
  spread: { tokens: ['the', 'a', 'cat', 'dog', 'sat', 'ran', 'zebra', 'quokka'], logits: [3.0, 2.6, 2.2, 1.4, 1.0, 0.2, -1.0, -2.0] },
  sure: { tokens: ['the', 'a', 'cat', 'dog', 'sat', 'ran', 'zebra', 'quokka'], logits: [9.0, 3.0, 2.0, 1.0, 0.0, -1.0, -2.0, -3.0] }
};

/** Softmax of the logits divided by the temperature. Temperature 0 is greedy decoding: all the weight on the top token (ties go to the first). */
export function softmax(logits, temperature) {
  if (temperature <= 0) {
    const top = logits.indexOf(Math.max(...logits));
    return logits.map((_, i) => (i === top ? 1 : 0));
  }
  const scaled = logits.map((z) => z / temperature);
  const peak = Math.max(...scaled);
  const exps = scaled.map((z) => Math.exp(z - peak));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / total);
}

/**
 * The whole pipeline for one table. `topK` 0 and `topP` 1 mean "off". Returns the tokens sorted by probability after temperature, and for each: its probability after
 * temperature, whether top-k kept it, the probability after top-k renormalised, whether top-p kept it, and the final renormalised probability (0 when cut).
 */
export function pipeline(table, { temperature, topK = 0, topP = 1 }) {
  const probs = softmax(table.logits, temperature);
  const order = probs.map((_, i) => i).sort((a, b) => probs[b] - probs[a] || a - b);
  const rows = order.map((i, rank) => ({ index: i, token: table.tokens[i], rank, p: probs[i], keptK: topK <= 0 || rank < topK }));
  const massK = rows.reduce((sum, r) => sum + (r.keptK ? r.p : 0), 0);
  rows.forEach((r) => { r.pK = r.keptK ? r.p / massK : 0; });
  // top-p walks down the list of the survivors, adding probabilities (renormalised after top-k) until the total reaches p; the token that crosses is kept
  let running = 0;
  let stopped = false;
  rows.forEach((r) => {
    r.running = null;
    if (!r.keptK) { r.keptP = false; return; }
    if (stopped) { r.keptP = false; return; }
    r.keptP = true;
    running += r.pK;
    r.running = running;
    if (topP < 1 && running >= topP - 1e-12) stopped = true;
  });
  const massP = rows.reduce((sum, r) => sum + (r.keptP ? r.pK : 0), 0);
  rows.forEach((r) => { r.final = r.keptP ? r.pK / massP : 0; });
  return { rows, kept: rows.filter((r) => r.keptP).length, massK, massP };
}

/** Entropy in bits of a list of probabilities. */
export const entropyBits = (ps) => -ps.reduce((sum, p) => sum + (p > 0 ? p * Math.log2(p) : 0), 0);

/** Draws `n` tokens from the final distribution with a seeded generator (inverse of the cumulative sum, over the sorted rows). Returns the count of each row. */
export function draw(rows, n, seed) {
  const random = mulberry32(seed);
  const counts = new Array(rows.length).fill(0);
  for (let t = 0; t < n; t += 1) {
    const u = random();
    let cumulative = 0;
    let pick = -1;
    for (let i = 0; i < rows.length; i += 1) {
      if (rows[i].final <= 0) continue;
      cumulative += rows[i].final;
      pick = i;
      if (u < cumulative) break;
    }
    counts[pick] += 1;
  }
  return counts;
}
