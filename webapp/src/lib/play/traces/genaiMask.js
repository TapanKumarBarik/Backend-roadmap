// The masks of lesson 07 of the transformer track: which cells of an n x n table a query may read (none, causal, padding, sliding window, prefix), what the softmax does with a
// forbidden score written as -infinity or, wrongly, as 0, and the leak tests of the lesson's program (Section 4 parts 1 to 3). Written to print that program's numbers: the
// score matrix, X and the three projection matrices are the lesson's.

export const NEG = -Infinity;
export const TYPES = ['none', 'causal', 'padding', 'window', 'prefix'];

/** The 4 x 4 score matrix of the lesson's part 1. */
export const SCORES = [
  [2.4, -1.8, 0.5, -3.1],
  [1.1, 3.2, -0.4, 0.8],
  [-0.5, 0.2, 1.9, -1.2],
  [0.3, -1.1, 2.2, 4.5]
];
/** The four tokens and the three matrices of the lesson's parts 2 and 3. */
export const X = [[1, 0, 1], [0, 2, 0], [1, 1, 1], [2, 0, 1]];
export const W_Q = [[1, 0], [0, 1], [1, 1]];
export const W_K = [[0, 1], [1, 0], [1, 1]];
export const W_V = [[1, 1], [0, 2], [1, 0]];
/** The edits the lesson makes: the last token becomes [0, 3, 5]; the pad slot (slot 0) holds [9, -9, 9]. */
export const EDIT_LAST = [0, 3, 5];
export const EDIT_PAD = [9, -9, 9];

/**
 * allowed[i][j]: may query i read key j. `type` is one of TYPES; `pad` is the number of left padding slots, which no token may read whatever the type (masks combine by "and");
 * `window` is W (the token and the W - 1 before it); `prefix` is P (the first P tokens read each other, the rest are causal). Padding as a type reads everything real.
 */
export function allowedGrid(type, n, { pad = 0, window = 3, prefix = 3 } = {}) {
  const grid = [];
  for (let i = 0; i < n; i += 1) {
    const row = [];
    for (let j = 0; j < n; j += 1) {
      let ok;
      if (type === 'causal') ok = j <= i;
      else if (type === 'window') ok = i - window < j && j <= i;
      else if (type === 'prefix') ok = j <= i || j < prefix;
      else ok = true; // none and padding alone
      row.push(ok && j >= pad);
    }
    grid.push(row);
  }
  return grid;
}

export const countAllowed = (grid) => grid.reduce((sum, row) => sum + row.filter(Boolean).length, 0);

/** softmax as the lesson writes it: subtract the row maximum, exponentiate, divide. A row of only -infinity gives NaN, because -inf minus -inf is NaN. */
export function softmaxRow(row) {
  let top = -Infinity;
  for (const v of row) if (v > top) top = v;
  const e = row.map((v) => Math.exp(v - top));
  const total = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / total);
}

/** The weights of every row of `scores` when the cells that are not allowed are written as `fill` (NEG or 0), and the weight each row gives to the forbidden cells. */
export function maskedWeights(scores, allowed, fill) {
  return scores.map((row, i) => {
    const weights = softmaxRow(row.map((s, j) => (allowed[i][j] ? s : fill)));
    const forbidden = row.reduce((sum, _, j) => (allowed[i][j] ? sum : sum + weights[j]), 0);
    return { weights, forbidden, nothingToRead: !allowed[i].some(Boolean) };
  });
}

const matmul = (a, b) => a.map((row) => b[0].map((_, c) => row.reduce((sum, v, k) => sum + v * b[k][c], 0)));

/** The lesson's `attention(x, allowed, fill)`: a row with nothing to read outputs zeros instead of 0/0 (or a NaN). */
export function attention(x, allowed, fill) {
  const q = matmul(x, W_Q);
  const k = matmul(x, W_K);
  const v = matmul(x, W_V);
  return q.map((qi, i) => {
    if (!allowed[i].some(Boolean)) return [0, 0];
    const scores = k.map((kj) => qi.reduce((sum, a, c) => sum + a * kj[c], 0) / Math.sqrt(2));
    const w = softmaxRow(scores.map((s, j) => (allowed[i][j] ? s : fill)));
    return [0, 1].map((c) => w.reduce((sum, wj, j) => sum + wj * v[j][c], 0));
  });
}

const movedBy = (a, b, rows) => rows.map((i) => Math.max(...a[i].map((x, c) => Math.abs(x - b[i][c]))));

/**
 * The two leak tests of the lesson on a 4-token layer with this mask and fill: edit the last token and see how far each earlier output row moves (rows 0 to 2, part 2),
 * and change what the first slot holds and see how far each other row moves (rows 1 to 3, part 3).
 */
export function leakTests(allowed, fill) {
  const base = attention(X, allowed, fill);
  const lastEdited = X.map((r, i) => (i === X.length - 1 ? EDIT_LAST : r));
  const padEdited = X.map((r, i) => (i === 0 ? EDIT_PAD : r));
  const n = X.length;
  const earlier = [...Array(n - 1).keys()];
  const others = [...Array(n - 1).keys()].map((i) => i + 1);
  return {
    lastToken: movedBy(base, attention(lastEdited, allowed, fill), earlier),
    padSlot: movedBy(base, attention(padEdited, allowed, fill), others)
  };
}

/** The rows that have nothing to read under this grid. */
export const emptyRows = (grid) => grid.map((row, i) => (row.some(Boolean) ? -1 : i)).filter((i) => i >= 0);

/** The number of cells a mask of each type allows at n = 8 with the lesson's settings (Step 2 of the lab): 36 of 64 causal, 21 window W = 3, 39 prefix P = 3, 64 prefix P = 8. */
export const SHAPE_N = 8;
