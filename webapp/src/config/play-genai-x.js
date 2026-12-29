// The words of four pieces of the embeddings and vector databases track (lessons 03, 04, 08 and 13: lib/play/widgets/genaiEmb{Metrics,Concentration,Overlap,Ivf}.js, group "genaix"). Loaded with
// the piece, never from the first-page bundle.

const num = (x) => x.toLocaleString('en-US');

export const PLAY_GENAI_X = {
  metrics: {
    toy: 'Section 3 of the lesson: one query and four documents in two dimensions, so every number can be checked by hand. Edit any number. Real embeddings have hundreds of dimensions; only the arithmetic carries over.',
    presetsLabel: 'Start from',
    presets: { lesson: 'The lesson\'s four documents', lab: 'Lab: B = [0.5, 0.1]' },
    normalise: 'Divide every vector, the query included, by its own length',
    queryLabel: 'Query',
    docLabel: (id) => `Document ${id}`,
    xLabel: (who) => `${who}, first number`,
    yLabel: (who) => `${who}, second number`,
    tableHead: ['Doc', 'Vector', 'Length', 'Dot', 'Cosine', 'L2 distance'],
    rankLabels: { dot: 'By dot product, largest first', cosine: 'By cosine, largest first', l2: 'By L2 distance, smallest first' },
    differ: (r) => `Three metrics, different questions: dot product ${r.dot.join(' > ')}, cosine ${r.cosine.join(' > ')}, L2 distance ${r.l2.join(' > ')}.`,
    same: (r) => `All three metrics give the same order: ${r.cosine.join(' > ')}.`,
    sameNote: 'Equal lengths make the dot product and the L2 distance follow the angle, so the three agree. With every length at 1, dot = cosine and L2 squared = 2 - 2 cos.',
    differNote: 'The dot product also counts how long a document is, cosine only the angle, and L2 the gap between the two tips: a long aligned vector wins by dot product and loses by L2.',
    thresholdTitle: 'Moving a threshold between metrics (unit vectors only)',
    thresholdLabel: 'Cosine threshold t',
    thresholdValue: (t) => `cosine >= ${t.toFixed(2)}`,
    thresholdFacts: { distance: 'Cosine distance <=', l2: 'L2 distance <=', slip: 'Slip: the same number as an L2 limit admits cosine >=' },
    thresholdHow: { distance: '1 - t', l2: 'sqrt(2 - 2t)', slip: '1 - t^2 / 2' },
    thresholdHead: ['Cosine >=', 'Cosine distance <=', 'L2 distance <='],
    thresholdNote: 'Exact for unit vectors only: for vectors of unequal length no conversion exists, because the L2 distance depends on the lengths.',
    recordedTitle: 'Recorded run on a real model (not computed here)',
    recordedHead: ['Vectors', 'Metric', 'nDCG@10', 'Top-10 overlap with cosine'],
    recordedRows: [
      ['mxbai raw (not unit)', 'cosine', '79.5', '10.0 / 10'],
      ['mxbai raw (not unit)', 'dot', '76.2', '7.4 / 10'],
      ['mxbai raw (not unit)', '-L2', '79.4', '8.7 / 10'],
      ['MiniLM (unit length)', 'cosine', '80.5', '10.0 / 10'],
      ['MiniLM (unit length)', 'dot', '80.5', '10.0 / 10'],
      ['MiniLM (unit length)', '-L2', '80.5', '10.0 / 10']
    ],
    recordedNote: 'The lesson\'s SciFact subset (800 documents, 300 queries), on that machine on 2026-12-26. One unnormalised model on one retrieval set shows the size of the effect there, not a rule.'
  },

  concentration: {
    toy: 'The first program of Section 4 of the lesson, repeated here with its own seed (CPython\'s random.Random(0) written out in JavaScript), so these are the lesson\'s numbers: 120 random Gaussian points and 6 queries for each size. Random points are the worst case; the last stop shows data that is not random (the lesson prints only its contrast; its mean and spread come from the same program).',
    sliderLabel: 'Numbers per vector',
    stops: (d, sheet) => (sheet ? `${num(d)} numbers, but only 5 degrees of freedom` : `d = ${num(d)}`),
    stripTitle: (d, sheet) => `The distances from the first query to the 120 points, ${sheet ? 'on the 5-degree sheet' : `at d = ${num(d)}`}, as a multiple of their mean`,
    axis: ['0', '1 x mean', '2 x mean', '3 x mean'],
    stripLabel: 'Each tick is one of the 120 points',
    extremes: (near, far) => `Nearest ${near.toFixed(2)} x the mean, farthest ${far.toFixed(2)} x the mean.`,
    facts: { mean: 'Mean distance', spread: 'Spread: std / mean', contrast: 'Contrast (farthest - nearest) / nearest' },
    spreadHow: (sheet, predicted) => (sheet ? 'the 1/sqrt(2d) rule is for random points' : `the lesson's formula 1/sqrt(2d) = ${predicted}`),
    meanHow: 'average over the 6 queries',
    contrastHow: 'average over the 6 queries',
    caption: (d, sheet, c, ratio) => {
      const far = c < 1 ? `${Math.round(c * 100)} percent farther than the nearest` : `${(c + 1).toFixed(1)} times as far as the nearest`;
      return sheet
        ? `The same 512 numbers per vector, but the points have only 5 degrees of freedom: the farthest point is ${far} (contrast ${c.toFixed(2)}), where random points at 512 numbers give 0.14.`
        : `At ${num(d)} numbers per vector the spread of the distances (std / mean) is ${ratio}, and the farthest point is ${far} (contrast ${c.toFixed(2)}).`;
    },
    tableTitle: 'The lesson\'s table, the stop you are on marked',
    tableHead: ['Numbers', 'Mean dist', 'std / mean', '1/sqrt(2d)', 'Contrast'],
    sheetRow: '5 degrees of freedom in 512',
    volumeTitle: 'Where the volume goes (the arithmetic of Section 3)',
    volumeHead: ['d', 'Ball / cube', 'Outer 1% shell'],
    volumeNote: 'The ball is the largest one inside the cube [-0.5, 0.5]^d; the shell is the share of a unit ball within 1 percent of its surface. Almost all of the cube sits in its corners, and every point of a ball is near its boundary.',
    note: 'The contrast falls from 37.5 at d = 2 to 0.10 at d = 1,024, because independent coordinates add to the mean in proportion to d but to the spread only in proportion to sqrt(d). With 120 points and 6 queries per row the second decimal is noisy, as the lesson says.'
  },
  overlap: {
    toy: 'Section 4 of the lesson on its own document of 2,000 token positions (made up, only a length): windows of W tokens that overlap by O, and an answer of L tokens that either sits whole inside one window or is cut. The survival numbers try every start position of the answer, so they are exact. A real chunker counts the tokens of a real tokenizer.',
    presetsLabel: 'Rows of the lesson',
    presets: { none: 'No overlap', o16: 'Overlap 16', o32: 'Overlap 32' },
    window: 'Window W (tokens)',
    overlap: 'Overlap O (tokens)',
    answer: 'Answer length L (tokens)',
    where: 'Where the answer starts (token)',
    stripLabel: (view) => `The first ${num(view)} tokens of the document: each bar is one window, the band is the answer`,
    windowName: (k, s, e) => `window ${k}: tokens ${s} to ${e}`,
    holds: (L, x, k, s, e) => `An answer of ${L} tokens starting at token ${x} (tokens ${x} to ${x + L}) sits whole inside window ${k} (tokens ${s} to ${e}).`,
    cut: (L, x) => `An answer of ${L} tokens starting at token ${x} (tokens ${x} to ${x + L}) is cut: no window holds it whole, so no single chunk has all of it.`,
    facts: { chunks: 'Chunks for 2,000 tokens', inflation: 'Index size against no overlap', survival: 'Start positions that keep the answer whole', sure: 'Always whole up to' },
    chunksHow: (stride) => `1 + ceil((2000 - W) / ${stride}), stride W - O = ${stride}`,
    inflationHow: 'W / (W - O)',
    survivalHow: (L) => `of every start position of a ${L}-token answer`,
    sureValue: (L) => `${L} tokens`,
    sureHow: 'O + 1, the lesson\'s rule (checked for every length it tried)',
    tableTitle: 'Survival of an answer by overlap, for this window (the lesson\'s table at W = 64)',
    tableHead: ['Overlap O', 'Chunks', 'Inflation', ...[16, 33, 48, 64].map((L) => `L = ${L}`)],
    note: 'The price rises faster than the protection: the lesson goes from O = 32 to O = 48 to protect 48-token answers, and the index doubles again. Choose O from the length of the answers you need whole, not from a percentage. Whole in some chunk is not the same as retrieved: the two chunks that overlap the same place can rank next to each other and use two of the k slots (the lesson measures that on real text).'
  },
  ivf: {
    toy: 'The toy index of Section 4 of the lesson, built here with its own seed (CPython\'s random.seed(13) written out in JavaScript): 2,000 constructed unit vectors in 16 dimensions, 30 loose clusters, 50 queries, and 30 lists whose centres are 30 random data points, not trained. A real IVF index trains its centres with k-means and does much better at the same scan share (lesson 15).',
    label: 'Probing the lists of one query',
    unit: 'Probe',
    queryLabel: 'Query (0 to 49)',
    stageTitle: 'The 30 lists in the order this query probes them: a number is how many of its 10 true neighbours the list holds',
    listsLabel: 'Lists, nearest centre first',
    neighboursLabel: 'The 10 true neighbours of this query',
    foundAt: (rank, probe) => `Neighbour ${rank}: found in probe ${probe}`,
    missing: (rank) => `Neighbour ${rank}: not found yet`,
    start: (q) => `Query ${q}. Exact search scores all ${num(2000)} vectors and returns the 10 true neighbours. The index has not looked at anything yet: probe the list whose centre is nearest to the query, then the next, and watch what it finds.`,
    step: (p, t) => `Probe ${p.probe}: the list of centre ${p.centre} holds ${p.size} vectors and ${p.found} of the 10 true neighbours. So far ${p.hits} of 10 found (recall@10 = ${t.recall}), ${num(p.scored)} vectors scored (${t.share} percent of the exact scan, the 30 centre comparisons included).`,
    stepEnd: (p) => `Probe ${p.probe}: every list is probed, so all 10 true neighbours are found, at the price of ${num(p.scored)} scores: the exact scan plus the 30 centre comparisons.`,
    facts: { found: 'Found by this query', scored: 'Vectors scored by this query', mean: 'Mean recall@10 of all 50 queries at this nprobe', meanScored: 'Mean vectors scored over the 50 queries' },
    foundHow: (hits) => `${hits} of the 10 true neighbours`,
    scoredHow: (share) => `${share} percent of the ${num(2000)} an exact scan scores`,
    meanHow: 'the lesson\'s table row when nprobe is 1, 2, 4 or 8',
    tableTitle: 'The lesson\'s table, from all 50 queries',
    tableHead: ['nprobe', 'Mean recall@10', 'Vectors scored', 'Share of exact'],
    sizes: (min, max) => `List sizes: smallest ${min}, largest ${max}, because the centres are random data points.`,
    note: 'Cost and recall rise together as nprobe rises, and nothing below scanning everything gives recall 1.0 on every query. Recall is counted per query and then averaged, so the mean hides the spread between queries: change the query number and compare.'
  }
};
