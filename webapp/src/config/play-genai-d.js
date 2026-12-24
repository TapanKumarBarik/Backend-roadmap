// The words of the GenAI transformer-track pieces of set D (lib/play/widgets/genaiDilution.js, genaiDkScale.js, genaiMaskGrid.js; group "genaid"). Loaded with the piece, never
// from the first-page bundle.
export const PLAY_GENAI_D = {
  dilution: {
    label: 'The weight one attention score keeps as the sequence grows, and the size of the score table',
    toy: 'A toy, as in the lesson: one position has the score you set and every other position has score 0. A trained model\'s other scores are not all 0, so this shows the shape of the effect, not the numbers of any model.',
    length: 'Sequence length n',
    score: 'Score of the one position, s',
    lengthOf: (e) => `2 to the power ${e}`,
    lessonRows: 'Lengths of the lesson\'s tables',
    lessonScores: 'Scores of the lesson\'s table',
    result: (n, s, w, others, each) => `With n = ${n.toLocaleString('en-US')} positions and a score of ${s} for position 0: position 0 keeps ${w} of the weight. The other ${n - 1 === 1 ? '1 position shares' : `${(n - 1).toLocaleString('en-US')} positions share`} ${others} (${each} each).`,
    barLabel: (w) => `Position 0: ${w} of the weight`,
    barOne: 'position 0',
    barRest: 'all the others',
    formula: 'weight = e^s / (e^s + n − 1)',
    factsTitle: 'Read off',
    facts: {
      half: 'Length where it falls to one half',
      halfNote: (s) => `n − 1 = e^${s}, so n = 1 + e^${s}.`,
      need: 'Score that keeps 90% at this length',
      needNote: (n) => `s = ln(9 × (n − 1)) with n = ${n}.`,
      oneHop: 'Hops from position 0 to the last position',
      oneHopNote: 'Always 1, at any length: the path stays short, the weight is what dilutes.'
    },
    tableTitle: 'The lesson\'s table: the weight on position 0',
    tableHead: ['n', 's = 5', 's = 10', 's = 15'],
    tableNote: 'Your setting is marked where it falls on a row or a column of this table.',
    tableNow: 'your n',
    memoryTitle: 'The score table at this length',
    memory: {
      scores: 'Scores in one table (n × n)',
      scoresNote: (n) => `${n.toLocaleString('en-US')} × ${n.toLocaleString('en-US')}, for one head of one layer.`,
      size: 'Memory if all of it is stored in 16 bits',
      sizeNote: 'One head, one layer, 2 bytes per score. A real model has many heads and many layers, and some kernels never store the whole table.',
      grow: 'Compared with n = 512',
      growNote: (times, scores) => `${times} times as long, ${scores} times as many scores.`
    },
    memoryHead: ['n', 'Scores', 'Memory per head per layer'],
    costTitle: 'The other cost, at d = 512',
    cost: {
      attention: 'Self-attention, n² · d',
      recurrent: 'Recurrent layer, n · d²',
      ratio: 'Ratio, n / d',
      note: (n, ratio) => (ratio < 1 ? `At n = ${n.toLocaleString('en-US')}, below d, the attention layer does less work.` : ratio === 1 ? `At n = ${n.toLocaleString('en-US')} the two layers cost the same.` : `At n = ${n.toLocaleString('en-US')}, above d, the attention layer does ${ratio.toFixed(ratio < 10 ? 1 : 0)} times the work.`)
    },
    unitsNote: 'Multiply-adds with constants dropped, as in the lesson. A count of operations is not a measured time.'
  },

  dk: {
    label: 'Why attention divides by the square root of the head width',
    toy: 'Random queries and keys with independent entries of mean 0 and variance 1: the state at the start of training, not a trained model (lesson 06 measured the trained heads of GPT-2 layer 0 separately). The numbers of the five widths of the lesson are the ones its own program printed with random.seed(0).',
    width: 'Head width d_k',
    widthOf: (d) => `${d}`,
    lessonWidths: 'Widths of the lesson\'s tables',
    drawAgain: 'Draw again with a new seed',
    lessonRun: 'Back to the lesson\'s run (seed 0)',
    computing: (d) => `Drawing the random vectors for d_k = ${d}...`,
    source: {
      lesson: (d, seed) => `This is the lesson's own run: the program with random.seed(${seed}) printed these numbers for d_k = ${d}.`,
      lessonRow: 'The row below is the lesson\'s Section 3 row (5 keys at d_k = 1024).',
      other: (d, seed) => `d_k = ${d} is not one of the lesson's widths, or the seed is not 0: this is the same experiment on its own random numbers (seed ${seed}). Another seed gives other digits and the same pattern.`,
      otherRow: (d) => `This row is one query against 5 random keys at d_k = ${d}, drawn here; the lesson prints its row only for d_k = 1024.`
    },
    columns: { without: 'No divider', with: 'Divided by √d_k' },
    rows: {
      spread: 'Spread of the scores (standard deviation)',
      spreadNote: (d, root) => `For d_k = ${d} the spread of q · k is about √d_k = ${root}; divided, about 1.`,
      mean: 'Mean top weight, 8 keys',
      share: 'Rows whose top weight is above 0.99',
      shareNote: (queries) => `Out of ${queries} random queries, each against 8 random keys.`,
      slope: 'Slope of the runner-up\'s weight, one row',
      slopeNote: 'p × (1 − p) for the second-largest weight: how far that weight moves per unit change of its score.'
    },
    rowTitle: 'One row of 5 keys',
    rowHead: ['Key', 'Score', 'Weight', 'Score ÷ √d_k', 'Weight ÷ √d_k'],
    runnerUp: 'runner-up',
    result: (d, spread, spreadScaled, shareU, shareS, slopeU, slopeS) => `At d_k = ${d}: without the divider the scores have a spread of ${spread} and ${shareU} of the rows put more than 0.99 on one key (the runner-up's slope in the row below is ${slopeU}). Divided by √${d}, the spread is ${spreadScaled}, ${shareS} of the rows are saturated, and the slope is ${slopeS}.`,
    ratio: (r) => `The slope is about ${r} times larger with the divider.`,
    honest: 'The 0.99 and the slope describe random rows at initialisation. Training moves the queries and keys away from unit variance, and a trained head can choose a sharp row on purpose; the divider is the starting point, not a ban on sharp attention.'
  },

  mask: {
    label: 'Attention masks: which cells a token may read, and what zero and minus infinity do',
    toy: 'Four tokens with the lesson\'s own score matrix and matrices (not a trained model), or an 8-token grid that shows only the shape of each mask. Real masks are the same table of yes and no, built for the real length.',
    size: 'Tokens',
    sizes: { 4: '4 (with scores and leak tests)', 8: '8 (shapes only)' },
    type: 'Mask',
    types: { none: 'None', causal: 'Causal', padding: 'Padding', window: 'Sliding window', prefix: 'Prefix' },
    typeNote: {
      none: 'Every token reads every token, as an encoder does.',
      causal: 'Token i reads tokens j ≤ i, as a decoder does.',
      padding: 'No token reads the left-padding slots. Padding is combined with the other masks by "and".',
      window: 'Token i reads only itself and the W − 1 tokens before it.',
      prefix: 'The first P tokens read each other fully; every token after them is causal.'
    },
    pad: 'Left padding slots',
    window: 'Window W',
    prefix: 'Prefix P',
    fill: 'A forbidden score is written as',
    fills: { neg: '−∞ (correct)', zero: '0 (the bug)' },
    gridTitle: 'May a query (a row) read a key (a column)?',
    gridLabel: (type, allowed, total) => `${type} mask: ${allowed} of ${total} cells allowed`,
    allowedCount: (allowed, total) => `${allowed} of ${total} cells allowed.`,
    cellYes: 'reads',
    cellNo: 'blocked',
    padSlot: 'pad',
    rowName: (i) => `q${i}`,
    colName: (j) => `k${j}`,
    rowsTitle: 'What each row does with its scores',
    rowHead: ['Row', 'Weights the softmax gives', 'On blocked cells'],
    nothing: 'nothing to read',
    nanWord: 'NaN',
    nanNote: 'Every cell is −∞, so the row maximum is −∞ and −∞ − (−∞) is NaN: the row has no valid weights. The lesson\'s program gives such a row an output of zeros instead.',
    uniformNote: 'Every cell was written as 0, so the row reads all four keys equally, 0.25 each, though none is allowed.',
    leakTitle: 'The leak tests of the lesson',
    leakHead: ['Edit', 'Rows that moved', 'By how much (largest change)'],
    leakLast: 'The last token (to [0, 3, 5])',
    leakPad: 'What the first slot holds (to [9, −9, 9])',
    leakLastRows: 'rows 0 to 2',
    leakPadRows: 'rows 1 to 3',
    leakNote: 'A layer with no leak moves nothing: every number is exactly 0.',
    verdict: {
      leaks: 'A row moved: information crossed a blocked cell.',
      clean: 'Nothing moved: every blocked cell has weight exactly 0.',
      padOnlyNote: 'The padding-slot test only means something when slot 0 is a pad slot (the lesson\'s part 3).'
    },
    result: (typeName, fillName, forbiddenText, lastText, padText) => `${typeName} mask, forbidden written as ${fillName}. Weight on blocked cells: ${forbiddenText}. Edit the last token: ${lastText}. Change the first slot: ${padText}.`,
    shapeNote: 'The lesson\'s counts at 8 tokens: causal 36 of 64, window W = 3 21, prefix P = 3 39, prefix P = 8 64.',
    shapeOnly: 'The 8-token grid has no scores, so there is nothing to put −∞ or 0 into; switch to 4 tokens to see the weights and the leak tests.'
  }
};
