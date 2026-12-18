// The run behind the KMP piece (lecture 51): the same loops as the lecture's programs for the lps array and the search, run on the text and pattern the reader picks, with every look recorded.

/**
 * The lps array: `lps[k]` is the length of the longest proper prefix of `p[:k + 1]` that is also its suffix.
 *
 * @param {string} p
 */
export function lpsOf(p) {
  const lps = new Array(p.length).fill(0);
  let k = 0;
  for (let i = 1; i < p.length; i++) {
    while (k > 0 && p[i] !== p[k]) k = lps[k - 1];
    if (p[i] === p[k]) k++;
    lps[i] = k;
  }
  return lps;
}

/**
 * The search for `pattern` in `text`. Every step is kind 'look': text place `i` against pattern place `j` (`same` or not), then where the pair goes next (`next`: `i` moves on after a
 * match or when `j` is 0, and `j` falls back to `lps[j - 1]` after a miss), `found` (the start of a match that this look completed, else -1) and the number of `looks` so far. `start` and
 * `done` are the first and last steps. `slow` is the looks of trying every start place and comparing from its first letter.
 *
 * @param {string} text
 * @param {string} pattern
 */
export function kmpRun(text, pattern) {
  const n = text.length;
  const m = pattern.length;
  const lps = lpsOf(pattern);
  /** @type {Array<Record<string, any>>} */
  const steps = [{ kind: 'start', looks: 0, found: [] }];
  /** @type {number[]} */
  const found = [];
  let i = 0;
  let j = 0;
  let looks = 0;
  while (i < n) {
    const same = text[i] === pattern[j];
    looks++;
    let ni = i;
    let nj = j;
    let hit = -1;
    let kind = 'match';
    if (same) {
      ni = i + 1;
      nj = j + 1;
      if (nj === m) { hit = ni - m; found.push(hit); nj = lps[m - 1]; kind = 'found'; }
    } else if (j > 0) {
      nj = lps[j - 1];
      kind = 'fall';
    } else {
      ni = i + 1;
      kind = 'skip';
    }
    steps.push({ kind: 'look', how: kind, i, j, same, next: { i: ni, j: nj }, found: hit, looks, all: found.slice() });
    i = ni;
    j = nj;
  }
  let slow = 0;
  for (let s = 0; s + m <= n; s++) {
    let c = 0;
    while (c < m) { slow++; if (text[s + c] !== pattern[c]) break; c++; }
  }
  steps.push({ kind: 'done', looks, found: found.slice(), slow });
  return { steps, lps, found, looks, slow };
}
