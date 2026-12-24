// The words of three pieces of the landmark-models track, mixture of experts (lessons 12, 13 and 14: lib/play/widgets/genai{MoeRouter,Capacity,ExpertsTouched}.js, group "genaig"). Loaded
// with the piece, never from the first-page bundle.
export const PLAY_GENAI_G = {
  moe: {
    label: 'Route one token to its top-k experts and count what the layer stores and what a token uses',
    toy: 'The scores are made-up or the lesson\'s own: the six tokens of the lesson\'s tiny layer (random numbers, nothing trained, scores computed by its program with random.Random(0)). A trained router learns its scores from data; the gate and the counting are the same.',
    modeLabel: 'Which layer to count',
    modes: { tiny: 'The lesson\'s tiny layer', mixtral: 'Mixtral 8x7B' },
    modeNotes: {
      tiny: 'Section 4: a feed-forward block of 8 numbers in, 16 hidden, 8 out, with biases (280 numbers), and a router of 8 numbers per expert plus a bias.',
      mixtral: '"Going deeper": 32 layers, 4,096 wide, experts of 14,336 (three matrices each, no biases), 8 key/value heads, 32,000 words, input embedding and output head not tied. Experts fixed at 8; k can change.'
    },
    experts: 'Experts E',
    topK: 'Experts run per token, k',
    tokens: 'Router scores of one token',
    lessonTokens: 'A token of the lesson',
    lessonToken: (t) => `Token ${t}`,
    random: 'Other scores',
    scoreLabel: (e) => `Router score of expert ${e}`,
    scoreSource: {
      lesson: (t, e) => (e > 4 ? `Scores 0 to 3 are token ${t} of the lesson's program. Scores 4 to ${e - 1} are mine: the lesson's router has 4 experts.` : `These are the 4 scores the lesson's program computed for its token ${t}.`),
      mine: 'Scores of your own: move the sliders.',
      random: (n) => `Scores drawn from a bell curve of spread 2 on a fresh stream (draw ${n}); not from the lesson.`
    },
    routedTitle: 'What the router does with these scores',
    expertName: (e) => `Expert ${e}`,
    runs: (w) => `runs, weight ${w}`,
    skipped: 'not run for this token',
    scoreOf: (s) => `score ${s}`,
    gateNote: 'The k highest scores are kept and only those k go through a softmax, so the weights of the experts that run add up to 1. The other experts are never computed for this token, which is where the saving comes from.',
    countsTitle: 'What the layer stores and what a token uses',
    tinyFacts: {
      dense: 'One dense feed-forward block',
      denseHow: (d) => `${d} numbers, the thing every expert copies`,
      router: 'The router',
      routerHow: (d, e) => `8 × ${e} weights + ${e} biases`,
      total: 'Stored: all experts and the router',
      totalHow: (e, x) => `${e} experts + router, ${x} × one dense block`,
      active: 'Used by one token',
      activeHow: (k, x) => `${k} expert${k === 1 ? '' : 's'} + router, ${x} × one dense block`,
      runs: 'Expert runs for 6 tokens',
      runsHow: (ens) => `an ensemble that runs every expert would do ${ens}`
    },
    mixFacts: {
      expert: 'One expert (3 matrices)',
      oneLayer: 'All experts of one layer',
      total: 'Total parameters',
      totalHow: (diff) => (diff === 0 ? 'equals the bytes of the files on the Hub, to the byte' : ''),
      active: 'Active per token',
      activeHow: (k) => `shared parts + ${k} of 8 experts in each of 32 layers`,
      weights: 'Weights in 16-bit numbers',
      weightsHow: (gib, aGb, aGib) => `${gib} GiB. The active ones alone would be ${aGb} GB (${aGib} GiB).`,
      share: 'Experts\' share of the total',
      shareHow: 'attention, embeddings and norms are shared, so "8x7B" is not 8 times 7B'
    },
    activeShare: 'Active / total',
    tableTitle: 'The lesson\'s table for the tiny layer (lab Step 1)',
    tableHead: ['Experts', 'k', 'Stored', 'Used', 'Used / dense'],
    tableNote: 'Stored grows with the number of experts, used grows with k.',
    result: {
      tiny: (e, k, picks, total, active, share) => `Top-${k} of ${e} experts: ${picks}. The layer stores ${total} numbers and this token uses ${active} of them (${share}).`,
      mixtral: (k, picks, total, active, share) => `Top-${k} of 8 experts: ${picks}. Mixtral stores ${total} parameters and a token uses ${active} of them (${share}).`
    },
    pickList: (chosen, weights) => chosen.map((e, i) => `expert ${e} (${weights[i]})`).join(' and '),
    pickListMany: (chosen, weights) => chosen.map((e, i) => `${e} (${weights[i]})`).join(', '),
    unevenTitle: 'How uneven is a random router?',
    unevenNote: 'An untrained router is a random linear layer: 4 experts, top-1, tokens of 8 random numbers. Tokens each expert gets, for six seeds, as lab Step 2 counts them.',
    unevenSizes: { 6: '6 tokens', 600: '600 tokens' },
    unevenHead: ['Seed', 'Tokens per expert', 'Idle', 'Busiest'],
    unevenLesson: 'printed in the lesson',
    unevenOther: 'same program, not printed',
    unevenSummary: {
      6: (idleSeeds, total) => `With 6 tokens, ${idleSeeds} of ${total} seeds leave an expert with no tokens. An even share would be 1.5 tokens each, which is not possible, so some unevenness is just counting.`,
      600: (lo, hi) => `With 600 tokens no expert is idle and, for the lesson's seeds 0 to 2, the counts run from ${lo} to ${hi} against an even 150: a random router is only moderately uneven. The serious imbalance happens in training, which the next lesson is about.`
    }
  },

  capacity: {
    label: 'Set a capacity factor and see which tokens are dropped and which slots stay empty',
    toy: 'A calculator for the lesson\'s arithmetic on 4 experts and top-1. The requests are the lesson\'s: chosen by hand, not measured from a real model. Whether a real serving stack drops tokens or pads is something to check in that stack; the lesson says a Hub config has no capacity field.',
    presets: 'Tokens asked of each expert',
    presetNames: {
      even: 'Even, 16 each',
      section3: 'Section 3: 3, 17, 18, 26',
      hot: 'One hot expert: 10, 10, 10, 34',
      before: 'Router before training: 9, 21, 24, 10',
      after: 'Same router after 200 steps: 16 each',
      one: 'Everything to one expert'
    },
    countLabel: (e) => `Tokens asked of expert ${e}`,
    totalNow: (t) => `${t} tokens in the batch`,
    factor: 'Capacity factor',
    factorButtons: 'Factors of the lesson\'s table',
    slotsTitle: 'The slots of each expert',
    slotLine: (e, asked, cap, kept, dropped, empty) => `Expert ${e}: asked ${asked}, ${cap} slots. ${kept} kept${dropped ? `, ${dropped} dropped` : ''}${empty ? `, ${empty} slots empty` : ''}.`,
    legend: { kept: 'token kept', empty: 'empty slot (padding)', dropped: 'token dropped (skips the layer)' },
    facts: {
      capacity: 'Slots per expert',
      capacityHow: (f, t, n) => `ceil(${f} × ${t} / ${n})`,
      dropped: 'Tokens dropped',
      droppedHow: (share) => `${share} of the batch`,
      empty: 'Slots left empty',
      emptyHow: (slots, share) => `of ${slots} slots, ${share} are padding`,
      need: 'Smallest factor under 5% dropped',
      needHow: (dropped, empty, share) => `${dropped} dropped, ${empty} slots empty (${share})`,
      needNone: 'no factor from 1.00 to 3.00 gets under 5%'
    },
    setNeed: (f) => `Set the factor to ${f}`,
    result: (f, cap, dropped, total, droppedShare, empty, slots, emptyShare) => `Capacity factor ${f} gives each expert ${cap} slots: ${dropped} of ${total} tokens are dropped (${droppedShare}) and ${empty} of ${slots} slots are empty (${emptyShare}).`,
    resultNone: 'There are no tokens in the batch.',
    tableTitle: 'The factors of the lesson\'s Section 3 table, for these requests',
    tableHead: ['Factor', 'Slots each', 'Dropped', 'Empty slots'],
    tableNote: 'A lower factor saves compute and memory and drops tokens; a higher one drops fewer and pays for padding.',
    auxTitle: 'The Switch auxiliary loss for this load',
    auxFormula: 'loss = N × (f₁P₁ + … + f_N P_N)',
    auxHow: 'f is the fraction of tokens whose top choice is the expert, P the mean probability the router gave it. Even routing gives exactly 1 for any number of experts.',
    pModes: {
      measured: 'P measured by the lesson\'s router',
      follows: 'P follows f',
      even: 'P spread evenly',
      idle: 'P moved onto the idle experts'
    },
    pModeNotes: {
      measured: 'The mean probabilities the lesson\'s own router (random.Random(3), 64 tokens) gave, for its before and after counts.',
      follows: 'A router that is sure of every choice: P equals f. This is a reading of mine for counts that have no router behind them.',
      even: 'The router gives every expert probability 1/4 whatever it picks: the second case of "Going deeper".',
      idle: 'All the probability on experts that got no token, split evenly: the third case of "Going deeper". With no idle expert it falls back to P = f.'
    },
    pLabel: 'How to read P',
    auxHead: ['Expert', 'Tokens', 'f', 'P', 'f × P'],
    auxResult: (loss, even, worst) => `N × Σ f × P = ${loss}. Perfectly even routing gives ${even}; everything to one expert gives ${worst} (N).`,
    auxFromLesson: 'f and P here are the numbers the lesson printed for this router.',
    auxNoteFollows: 'P is read as equal to f, a choice of mine: the lesson\'s router has a smoother P for the same counts, and so a slightly different loss.',
    auxNoteIdle: 'With f frozen, the loss can go below 1 by moving probability to an idle expert, which is why the gradient pushes against whoever is busy now.',
    auxSource: {
      measured: 'Measured by the lesson\'s own router.',
      follows: 'P = f',
      even: 'P = 1/4 for every expert',
      idle: 'P on the idle experts'
    }
  },

  touched: {
    label: 'How many experts does a batch of tokens touch, and how many weights does a decoding step read?',
    toy: 'The lesson\'s model of the effect, not a measurement of Mixtral: every token picks its experts independently and equally often. Real routers repeat themselves (the lesson\'s Table 5 of the Mixtral paper), so real counts differ. No serving system was timed. Bytes use Mixtral\'s expert size (352,321,536 bytes) and 32 layers; other expert counts are hypothetical models.',
    experts: 'Experts per layer, E',
    topK: 'Experts per token, k',
    batch: 'Tokens in the decoding step',
    lessonBatches: 'Batches of the lesson\'s table',
    drawAgain: 'Draw again with a new seed',
    lessonRun: 'Back to the lesson\'s run (seed 0)',
    computing: 'Simulating 2,000 trials per batch size ...',
    source: {
      lesson: 'This is the lesson\'s own run: the program with random.Random(0), one stream through the batches 1, 2, 4, 8, 16, 64 with 2,000 trials each.',
      other: (e, k, seed) => `E = ${e} and k = ${k} with seed ${seed} are not the lesson's settings: the same experiment on another stream. The formula is exact for any setting.`,
      notRow: (b) => `A batch of ${b} is not one of the lesson's six rows: its number comes from a fresh run of 2,000 trials, not from the lesson's table.`
    },
    result: (b, k, e, avg, form, gb, share, all) => `A step of ${b} token${b === 1 ? '' : 's'}, each picking ${k} of ${e} experts: on average ${avg} experts are needed per layer (formula ${form}), so the step reads ${gb} GB of expert weights, ${share} of all ${all} GB.`,
    facts: {
      touched: 'Experts needed per layer',
      touchedHow: (form) => `formula ${form}`,
      read: 'Expert weights read per step',
      readHow: (layers) => `${layers} layers × experts needed × 352,321,536 bytes`,
      share: 'Share of all expert weights',
      shareHow: (all, one) => `all ${all} GB; ${one} GB for one token`,
      perToken: 'Read per token of the batch',
      perTokenHow: 'the step\'s bytes divided by its tokens: what batching shares'
    },
    barsTitle: 'The lesson\'s six batch sizes',
    barLabel: (b) => `${b} token${b === 1 ? '' : 's'}`,
    barText: (avg, e, form) => `${avg} of ${e} experts (formula ${form})`,
    barGb: (gb) => `${gb} GB`,
    note: 'Compute per token does not change with the batch. What changes is how many experts have to be read from memory: with a single token a step reads only the k experts that token picks in each layer, and with 8 experts and k = 2 a batch of 16 already needs nearly all of them. Decoding is often limited by how fast weights are read, so a sparse model\'s saving in bytes is real for small batches and largely gone for large ones, while its saving in arithmetic remains.'
  }
};
