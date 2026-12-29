// Lesson 08 of the embeddings track: the first program of Section 4 written out in JavaScript. A document of n tokens is cut into windows of W tokens that overlap by O, and an answer of L tokens
// either sits whole inside one window or is cut. The program tries every start position of the answer, so the fraction that survives is exact, not sampled.

export const N = 2000; // the lesson's document, in tokens
export const WINDOW = 64; // the lesson's window
export const OVERLAPS = [0, 8, 16, 32, 48];
export const ANSWERS = [16, 33, 48, 64];

/** Token windows [start, end) over n tokens with overlap O (the program's windows()). */
export function windows(n, W, O) {
  const step = W - O;
  const out = [];
  for (let i = 0; ; i += step) {
    out.push([i, Math.min(i + W, n)]);
    if (i + W >= n) return out;
  }
}

/** The fraction of start positions of an L-token answer that lie wholly inside at least one window (the program's survives()). */
export function survives(n, W, O, L) {
  const ws = windows(n, W, O);
  let ok = 0;
  for (let x = 0; x <= n - L; x += 1) if (ws.some(([s, e]) => s <= x && x + L <= e)) ok += 1;
  return ok / (n - L + 1);
}

/** The cost of an overlap: how many chunks, and the factor W / (W - O) that the index grows by. */
export const cost = (n, W, O) => ({ chunks: windows(n, W, O).length, stride: W - O, inflation: W / (W - O) });

/** Where an answer of L tokens starting at x sits: the index of the first window that holds it whole, or -1 when it is cut. */
export const holder = (ws, x, L) => ws.findIndex(([s, e]) => s <= x && x + L <= e);

/** The smallest answer length that some start position can cut (the lesson's rule says O + 2). */
export function firstCut(n, W, O) {
  for (let L = 1; L <= W; L += 1) if (survives(n, W, O, L) < 1) return L;
  return null;
}
