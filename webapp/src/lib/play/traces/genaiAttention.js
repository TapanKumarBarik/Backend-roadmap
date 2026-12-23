// Scaled dot-product attention on a sentence of seven words, with small query, key and value tables typed by hand. A trained model learns these numbers from data and has
// hundreds of columns; here each column has a name and the numbers are chosen so that the pattern the lesson describes (a pronoun looking at its noun) can be read. That is the
// toy part. The arithmetic is not: every score, softmax and weighted sum below is computed from those tables by the formula softmax(Q K^T / sqrt(d_k)) V.

export const TOKENS = ['The', 'cat', 'chased', 'the', 'mouse', 'it', 'fled'];
export const KEY_COLUMNS = ['noun', 'verb', 'living', 'early'];
export const VALUE_COLUMNS = ['cat', 'mouse', 'motion'];
export const DK = KEY_COLUMNS.length;

// What each word looks for (queries), what each word offers to be found by (keys) and what each word hands over once found (values).
export const Q = [
  [3, 0, 0, 2], // The: a noun, an early one
  [0, 3, 0, 0], // cat: a verb
  [3, 0, 0, 0], // chased: a noun
  [3, 0, 0, -2], // the: a noun, not an early one
  [0, 3, 0, 0], // mouse: a verb
  [0, 0, 3, -3], // it: a living thing, and not an early one
  [0, 0, 3, -1] // fled: a living thing, slightly preferring a later one
];
export const K = [
  [0, 0, 0, 0], // The
  [2, 0, 2, 1], // cat: a noun, living, early
  [0, 2, 0, 0], // chased: a verb
  [0, 0, 0, 0], // the
  [2, 0, 2, 0], // mouse: a noun, living, not early
  [0, 0, 1, 0], // it: a little living
  [0, 2, 0, 0] // fled: a verb
];
export const V = [
  [0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 0, 0], [0, 0, 1]
];


/**
 * Everything attention does for the word at `i`: for every word j the dot product q_i . k_j (with the sum written out), the score after dividing by sqrt(d_k), e to the
 * power of the score, the softmax weight, and then the weighted sum of the value rows.
 */
export function attentionRow(i) {
  /** @type {{ j: number, token: string, products: number[], dot: number, score: number, exp: number, weight: number, contribution: number[] }[]} */
  const rows = TOKENS.map((token, j) => {
    const products = Q[i].map((q, c) => q * K[j][c] + 0); // + 0 turns a -0 into 0
    const dotProduct = products.reduce((a, b) => a + b, 0);
    const score = dotProduct / Math.sqrt(DK);
    return { j, token, products, dot: dotProduct, score, exp: Math.exp(score), weight: 0, contribution: [] };
  });
  const maxScore = Math.max(...rows.map((r) => r.score));
  const total = rows.reduce((sum, r) => sum + r.exp, 0);
  // the softmax is taken after subtracting the biggest score (the standard guard against overflow); it changes no weight, only the size of the numbers on the way
  const shifted = rows.map((r) => Math.exp(r.score - maxScore));
  const shiftedTotal = shifted.reduce((a, b) => a + b, 0);
  rows.forEach((r, j) => { r.weight = shifted[j] / shiftedTotal; r.contribution = V[j].map((v) => r.weight * v); });
  const output = VALUE_COLUMNS.map((_, c) => rows.reduce((sum, r) => sum + r.contribution[c], 0));
  return { i, token: TOKENS[i], rows, total, output, best: rows.reduce((b, r) => (r.weight > b.weight ? r : b)) };
}

/** The whole weight matrix (row i = the weights of word i over all the words). */
export const weightMatrix = () => TOKENS.map((_, i) => attentionRow(i).rows.map((r) => r.weight));
