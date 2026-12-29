// Lesson 06 of the Retrieval-Augmented Generation track: Program 1's four one-line documents scored with Lucene's BM25 (idf = ln(1 + (N - df + 0.5) / (df + 0.5))), and Program 2's two tables
// (the term-frequency factor as tf grows, and the same term in a short, an average and a long document). Every number is computed here from the formula, never typed in.

/** The four constructed documents of the lesson's worked example. */
export const DOCS = [
  { id: 'd1', text: 'early cancellation costs 25 percent of the remaining fee' },
  { id: 'd2', text: 'cancel at any time with no fee' },
  { id: 'd3', text: 'refunds are paid within 7 business days' },
  { id: 'd4', text: 'early cancellation before the end of the term costs 25 percent early cancellation is a fee' }
];
export const DEFAULT_QUERY = 'early cancellation fee';
export const DEFAULTS = { k1: 1.2, b: 0.75 };

/**
 * The lesson's tokenizer: lower-case, runs of letters and digits.
 * @param {string} text
 * @returns {string[]}
 */
export const tokenize = (text) => String(text).toLowerCase().match(/[a-z0-9]+/g) || [];

/** Lucene's idf for a term found in df of N documents. */
export const idf = (n, df) => Math.log(1 + (n - df + 0.5) / (df + 0.5));

/** The length constant K = k1 (1 - b + b dl / avgdl) of one document. */
export const lengthK = (dl, avgdl, k1, b) => k1 * (1 - b + (b * dl) / avgdl);

/** The term-frequency factor of BM25, before it is multiplied by idf. */
export const tfFactor = (tf, dl, avgdl, k1, b) => (tf * (k1 + 1)) / (tf + lengthK(dl, avgdl, k1, b));

/**
 * Scores the documents for a query. `terms` lists each distinct query term with its document frequency, its idf and, for every document that holds it, tf, the length constant and the
 * contribution; `ranking` lists the documents that share at least one term, best first (ties by id), and `unscored` those that share none.
 */
export function score(query, k1 = DEFAULTS.k1, b = DEFAULTS.b, docs = DOCS) {
  const tokens = docs.map((d) => ({ id: d.id, text: d.text, words: tokenize(d.text) }));
  const n = tokens.length;
  const lengths = tokens.map((t) => t.words.length);
  const avgdl = lengths.reduce((a, c) => a + c, 0) / n;
  const total = new Map();
  const terms = [...new Set(tokenize(query))].map((term) => {
    const df = tokens.filter((t) => t.words.includes(term)).length;
    const weight = idf(n, df);
    const rows = [];
    for (const t of tokens) {
      const tf = t.words.filter((w) => w === term).length;
      if (tf === 0) continue;
      const K = lengthK(t.words.length, avgdl, k1, b);
      const part = (weight * tf * (k1 + 1)) / (tf + K);
      total.set(t.id, (total.get(t.id) || 0) + part);
      rows.push({ id: t.id, tf, dl: t.words.length, K, part });
    }
    return { term, df, idf: weight, rows };
  });
  const ranking = [...total.entries()].map(([id, s]) => ({ id, score: s, text: tokens.find((t) => t.id === id).text, dl: tokens.find((t) => t.id === id).words.length }))
    .sort((a, c) => (Math.abs(c.score - a.score) > 1e-12 ? c.score - a.score : a.id < c.id ? -1 : 1));
  const unscored = tokens.filter((t) => !total.has(t.id)).map((t) => t.id);
  return { n, lengths, avgdl, terms, ranking, unscored };
}

/** Program 2, first table: the factor for an average-length document as tf grows. */
export const TF_COLUMN = [1, 2, 3, 5, 10, 50, 1000];
export const saturation = (k1, b = DEFAULTS.b) => TF_COLUMN.map((tf) => ({ tf, factor: tfFactor(tf, 225, 225, k1, b), share: tfFactor(tf, 225, 225, k1, b) / (k1 + 1) }));

/** Program 2, second table: tf = 3 in a short, an average and a long document (avgdl = 225). */
export const LENGTHS = [50, 225, 900];
export const byLength = (k1, b) => LENGTHS.map((dl) => ({ dl, factor: tfFactor(3, dl, 225, k1, b) }));

/** Program 2's first two lines: the largest idf (a term in one document) and the smallest (a term in every document) for the SciFact corpus size. */
export const SCIFACT_N = 5183;
export const idfRange = (n = SCIFACT_N) => ({ largest: idf(n, 1), smallest: idf(n, n) });
