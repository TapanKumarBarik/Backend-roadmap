// Byte-pair encoding on a small corpus, the way lesson 03 of track 01 teaches it: count the adjacent pairs (weighted by how often each word occurs), merge the most frequent,
// repeat. Written to produce the numbers of that lesson's own programs (Steps 1 to 4 of its lab and the program of its Section 5), and the corpus-size table of lesson 08,
// Step 2. Symbols are strings; the end-of-word marker is an ordinary symbol `_` (Sennrich-style BPE, as the lesson uses it).

/** The corpora the lessons use. `tie` is the rule the lesson's own program uses on it (lab Step 3 takes the larger of tied pairs). `words` is [word, how many times], in the order the lesson lists them (that order is what "first seen" refers to). */
const PARAGRAPH = `
the tokenizer reads the text and cuts the text into pieces and the pieces are the tokens
a token is a piece of a word or a whole word and the model reads the tokens as numbers
the most common pairs of letters are joined first and the joined pieces are joined again
so the common words become one token and the rare words stay in smaller pieces
a tokenizer that has learned more merges makes shorter sequences but needs a larger table
the training of the tokenizer counts the pairs in the text and the pairs that occur most are merged
`;

/** Words of a text with their counts, in order of first appearance (a Python Counter over text.split()). */
export function wordCounts(text) {
  const counts = new Map();
  for (const w of text.split(/\s+/).filter(Boolean)) counts.set(w, (counts.get(w) || 0) + 1);
  return [...counts];
}

export const CORPORA = {
  walkthrough: { words: [['low', 5], ['lower', 2], ['newest', 6], ['widest', 3]], endMarker: '_', replay: 'lowest', limit: 12, tie: 'first' },
  section5: { words: [['low', 2], ['lower', 1], ['newest', 2], ['widest', 3]], endMarker: '_', replay: 'lowest', limit: 9, minCount: 2, tie: 'first' },
  paragraph: { words: wordCounts(PARAGRAPH), endMarker: '_', replay: 'tokenizers', limit: Infinity, tie: 'largest' },
  greedy: { words: [['bbbb', 1], ['bbc', 1], ['abc', 1], ['abd', 1]], endMarker: '', replay: 'abbb', limit: 6, tie: 'first' }
};

const compare = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
const comparePair = (p, q) => compare(p[0], q[0]) || compare(p[1], q[1]);
const key = (a, b) => `${a}\u0001${b}`;

/** The words as lists of symbols (each character, then the end marker if there is one). */
export function startCorpus(words, endMarker) {
  return words.map(([word, freq]) => ({ symbols: [...word, ...(endMarker ? [endMarker] : [])], freq }));
}

/** Adjacent pair counts, each pair counted once per occurrence times the word's frequency, in the order the pairs are first met. */
export function pairCounts(corpus) {
  const counts = new Map();
  for (const { symbols, freq } of corpus) {
    for (let i = 0; i + 1 < symbols.length; i += 1) {
      const k = key(symbols[i], symbols[i + 1]);
      const entry = counts.get(k);
      if (entry) entry.count += freq;
      else counts.set(k, { pair: [symbols[i], symbols[i + 1]], count: freq });
    }
  }
  return [...counts.values()];
}

/** Joins every adjacent occurrence of `pair`, left to right. */
export function mergeSymbols(symbols, pair) {
  const out = [];
  for (let i = 0; i < symbols.length; i += 1) {
    if (i + 1 < symbols.length && symbols[i] === pair[0] && symbols[i + 1] === pair[1]) { out.push(pair[0] + pair[1]); i += 1; } else out.push(symbols[i]);
  }
  return out;
}

/** Which of the tied pairs wins: the one met first, or the smallest or the largest by comparing the two symbols as text. */
export function pickPair(tied, tie) {
  if (tie === 'smallest') return tied.reduce((a, b) => (comparePair(b.pair, a.pair) < 0 ? b : a));
  if (tie === 'largest') return tied.reduce((a, b) => (comparePair(b.pair, a.pair) > 0 ? b : a));
  return tied[0];
}

/**
 * Trains BPE. Returns the base symbols, the starting corpus and one record per merge: the rank, the pair, its count, how many pairs tied for the top count, the top of the
 * pair table before the merge, the corpus after it and the number of tokens in that corpus (words weighted by frequency). Stops at `maxMerges`, when no pair is left, or
 * when the best count is below `minCount`.
 *
 * @param {Array<[string, number]>} words
 * @param {{ tie?: 'first' | 'smallest' | 'largest', endMarker?: string, maxMerges?: number, minCount?: number, tableSize?: number }} [options]
 */
export function train(words, { tie = 'first', endMarker = '_', maxMerges = Infinity, minCount = 1, tableSize = 8 } = {}) {
  let corpus = startCorpus(words, endMarker);
  const base = [...new Set(corpus.flatMap((w) => w.symbols))].sort();
  const initial = { corpus, tokens: tokenCount(corpus) };
  const steps = [];
  while (steps.length < maxMerges) {
    const counts = pairCounts(corpus);
    if (!counts.length) break;
    const top = Math.max(...counts.map((c) => c.count));
    if (top < minCount) break;
    const tied = counts.filter((c) => c.count === top);
    const chosen = pickPair(tied, tie);
    const table = [...counts].sort((a, b) => b.count - a.count).slice(0, tableSize); // stable: ties keep the order they were met in
    corpus = corpus.map(({ symbols, freq }) => ({ symbols: mergeSymbols(symbols, chosen.pair), freq }));
    steps.push({ rank: steps.length + 1, pair: chosen.pair, token: chosen.pair.join(''), count: top, tied: tied.length, pairs: counts.length, table, corpus, tokens: tokenCount(corpus) });
  }
  return { base, initial, steps };
}

/** Tokens in a corpus: the symbols of every word times its frequency. */
export const tokenCount = (corpus) => corpus.reduce((sum, { symbols, freq }) => sum + symbols.length * freq, 0);

/** The merge rules of a training run, in order, as pairs. */
export const mergesOf = (steps) => steps.map((s) => s.pair);

/** Encodes a word by replaying `merges` in order (nothing is counted). Returns the final tokens and the list of rules that changed something, with the tokens after each. */
export function encodeWord(word, merges, endMarker = '_') {
  let tokens = [...word, ...(endMarker ? [endMarker] : [])];
  const start = tokens;
  const trace = [];
  merges.forEach((pair, i) => {
    const next = mergeSymbols(tokens, pair);
    if (next.length !== tokens.length) trace.push({ rank: i + 1, pair, tokens: next });
    tokens = next;
  });
  return { start, trace, tokens };
}

/** The fewest entries a text can be split into using only entries of `vocab` (dynamic programming), or Infinity when it cannot be split. */
export function fewestTokens(text, vocab) {
  const best = [0, ...new Array(text.length).fill(Infinity)];
  for (let end = 1; end <= text.length; end += 1) {
    for (let start = 0; start < end; start += 1) if (vocab.has(text.slice(start, end))) best[end] = Math.min(best[end], best[start] + 1);
  }
  return best[text.length];
}

/** The vocabulary a run has after `k` merges: the base symbols and the merged tokens. */
export function vocabAfter(base, steps, k) {
  return new Set([...base, ...steps.slice(0, k).map((s) => s.token)]);
}
