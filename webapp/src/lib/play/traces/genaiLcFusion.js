// Lesson 09 of the LangChain and LangGraph track: Program 2b's rank fusion (EnsembleRetriever adds weight / (rank + 60) for every list a document is in), computed live on the one question the
// lesson prints its two ranked lists for; the recall numbers over the 32 labelled questions and Program 3's filter counts are recorded results of the lesson, never computed here.

/** The constant of the fusion, as the lesson read it in the installed source. */
export const C = 60;

export const QUESTION = 'how often is my data copied for disaster recovery (Orion)';
export const GOLD = 'Orion-backups';
/** Program 2b's ranked lists (the top five of each retriever). */
export const DENSE = ['Orion-backups', 'Orion-audit', 'Orion-invoices', 'Vega-backups', 'Orion-uploads'];
export const BM25 = ['Vega-backups', 'Vega-invoices', 'Orion-backups', 'Orion-invoices', 'Orion-audit'];

/**
 * The fused list for weights `[bm25, dense]`, best first: each document's score is the sum over the lists it is in of weight / (rank + c). Ties keep the order in which the documents first appear
 * (the keyword list, then the vector list, as the lesson's EnsembleRetriever(retrievers=[bm25, dense]) did).
 */
export function fuse(wBm25, wDense, c = C) {
  const rows = new Map();
  const add = (list, weight, key) => list.forEach((id, i) => {
    const row = rows.get(id) || { id, bm25: 0, dense: 0, ranks: {} };
    row[key] = weight / (i + 1 + c);
    row.ranks[key] = i + 1;
    rows.set(id, row);
  });
  add(BM25, wBm25, 'bm25');
  add(DENSE, wDense, 'dense');
  return [...rows.values()].map((r) => ({ ...r, score: r.bm25 + r.dense })).sort((a, b) => b.score - a.score);
}

/** The position (1 first) of the right document in the fused list. */
export const goldRank = (fused) => fused.findIndex((r) => r.id === GOLD) + 1;

/** The weights of the lesson's change-one-thing run, as [keyword, vector], with the recall@1 of the 16 paraphrase questions it printed, and the vector retriever alone. */
export const WEIGHT_RUNS = [
  { bm25: 0.1, dense: 0.9, recall1: 0.69 },
  { bm25: 0.5, dense: 0.5, recall1: 0.5 },
  { bm25: 0.9, dense: 0.1, recall1: 0.38 }
];
export const DENSE_ALONE_RECALL1 = 0.88;

/** The lesson's recorded run for a keyword weight (to one decimal), or null when the lesson did not run it. */
export const recordedAt = (wBm25) => WEIGHT_RUNS.find((r) => Math.abs(r.bm25 - wBm25) < 1e-9) || null;

/** Program 2's table, recorded: recall@1, recall@3 and MRR of each retriever on the 16 paraphrase questions and the 16 keyword questions. */
export const RECALL = {
  paraphrase: [
    { name: 'dense', r1: 0.88, r3: 1.0, mrr: 0.93 },
    { name: 'bm25', r1: 0.25, r3: 0.5, mrr: 0.4 },
    { name: 'bm25 normalised', r1: 0.31, r3: 0.56, mrr: 0.47 },
    { name: 'dense+bm25', r1: 0.5, r3: 0.94, mrr: 0.69 },
    { name: 'dense+bm25n', r1: 0.56, r3: 0.94, mrr: 0.74 }
  ],
  keyword: [
    { name: 'dense', r1: 0.94, r3: 1.0, mrr: 0.97 },
    { name: 'bm25', r1: 0.5, r3: 0.81, mrr: 0.66 },
    { name: 'bm25 normalised', r1: 0.38, r3: 0.81, mrr: 0.6 },
    { name: 'dense+bm25', r1: 0.62, r3: 0.88, mrr: 0.78 },
    { name: 'dense+bm25n', r1: 0.5, r3: 0.88, mrr: 0.72 }
  ]
};

/** Program 3, recorded: the right document found among 16 questions, filtering inside the search (pre) or after the top k (post). `empty` is how many questions the post-filter returned nothing for (printed for two tenants). */
export const FILTER_RUNS = [
  { tenants: 2, docs: 16, rows: [{ k: 1, pre: 16, post: 8, empty: 8 }, { k: 2, pre: 16, post: 16, empty: 0 }, { k: 4, pre: 16, post: 16, empty: 0 }] },
  { tenants: 7, docs: 56, rows: [{ k: 1, pre: 16, post: 4 }, { k: 4, pre: 16, post: 9 }, { k: 8, pre: 16, post: 15 }] }
];
