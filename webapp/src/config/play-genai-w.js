// The words of four pieces of the Prompt Engineering track (lessons 00, 05, 09 and 10: lib/play/widgets/genaiPrompt{Prefix,Vote,Fence,Chain}.js, group "genaiw"): a prompt cut into cache blocks and
// where one changed token falls, the vote of n chains, a fence an attacker tries to close, and a chain of stages with a gate. Loaded with the piece, never from the first-page bundle.

const num = (x) => x.toLocaleString('en-US');

export const PLAY_GENAI_W = {
  prefix: {
    label: 'Four requests against a prefix cache, one request at a time',
    unit: 'Request',
    toy: 'Program 1 of lesson 00. A serving system cuts a prompt into blocks of 16 tokens, gives each block an identity that covers it and everything before it, and reuses a block only if an earlier request stored the same one, up to the first miss. Words stand in for tokens and the 16 is the lesson\'s choice; real systems choose their own block sizes. The price is the lesson\'s made-up 2.00 dollars per million input tokens, with a reused token at 0.1 of it.',
    layoutLabel: 'Where the timestamp sits in the prompt',
    layouts: { volatile: 'Timestamp first', static: 'Timestamp after the 96 policy tokens' },
    stageTitle: 'The four requests: 96 policy tokens, one timestamp token and a question of 5 words, 102 tokens each',
    row: (n, ts) => `Request ${n}, ${ts}`,
    notYet: 'not sent yet',
    block: (i) => `Block ${i}`,
    stored: 'new',
    reused: 'reused',
    tsMark: 'has the timestamp',
    blockLabel: (i, hit, ts) => `Block ${i}: ${hit ? 'reused from an earlier request' : 'computed and stored'}${ts ? ', holds the timestamp' : ''}`,
    tail: (n, withTs) => `${n} left over${withTs ? ', with the timestamp' : ''}: not a full block, never reused`,
    rowSummary: (hit, blocks, tokens) => `${hit} of ${blocks} blocks reused = ${tokens} tokens`,
    start: 'No request has been sent, so the cache is empty. Step to see each request cut into six blocks of 16 tokens and the blocks an earlier request already stored.',
    step: (n, hit, blocks, cached, total) => (n === 1
      ? `Request 1: nothing is stored yet, so all ${blocks} blocks are computed and stored. Running total: ${cached} of ${total} tokens reused.`
      : hit === 0
        ? `Request ${n}: the very first block holds the timestamp, which is new, and each block's identity covers everything before it, so no block matches (0 of ${blocks}). Running total: ${cached} of ${total} tokens reused.`
        : `Request ${n}: the ${hit} policy blocks are the same as request 1's, so all ${hit} are reused (${hit * 16} tokens); only the 6 left-over tokens, the timestamp and the question, are new. Running total: ${cached} of ${total} tokens reused.`),
    totals: 'So far',
    totalsLine: (total, cached, share, cost) => `${num(total)} tokens sent, ${num(cached)} reused (${share}%), made-up input cost $${cost}`,
    posTitle: 'Change one token of a 96-token prompt and send it again',
    posSlider: 'Position of the changed token (0 is the first token)',
    posValue: (p) => `position ${p}`,
    posResult: (pos, hit, blocks, tokens) => `A change at position ${pos} keeps ${hit} of ${blocks} blocks: ${tokens} tokens reused. The rule is floor(position / 16) blocks.`,
    posHead: ['Position of the change', 'Blocks reused', 'Tokens reused'],
    posNote: 'A change inside the first block loses everything; a change at position 95 still keeps five of six blocks; the last partial block of a real prompt can never be reused.',
    note: 'Both layouts send the same 408 tokens of the same text. Only the place of one changing token differs, and with it whether the 96 tokens of policy are reused. The lesson measures the same effect on a real small model.'
  },

  vote: {
    toy: 'The worked example of lesson 05. Every chain is right with probability p, independently of the others, which real chains of one problem are not: the lesson measures a real model and its gains are smaller. Two answers: every wrong chain says the same wrong answer, and the right one wins with more than half of the votes (an exact sum). Spread: a wrong chain lands on one of k wrong answers with equal chance, the answer with the most votes wins and ties are broken at random (the lesson\'s simulation of 20,000 trials with random.seed(0), run here with the same random numbers).',
    p: 'p, the chance that one chain is right',
    n: 'n, the chains drawn (odd)',
    k: 'k, the number of different wrong answers',
    presetsLabel: 'The lesson\'s values of p',
    caption: (p, n, k, a, b) => `At p = ${p.toFixed(2)} and ${n} chain${n === 1 ? '' : 's'}: with two answers the right one wins ${a} of the time; with wrong answers spread over ${k} values it wins ${b}.`,
    one: 'One chain',
    oneHow: 'the chance that a single chain is right',
    two: 'Two answers, majority',
    twoHow: (verdict) => `exact sum. ${verdict}`,
    spread: (k) => `Wrong answers spread over ${k}`,
    spreadHow: (verdict) => `seeded simulation. ${verdict}`,
    verdicts: { better: 'Better than one chain.', worse: 'Worse than one chain.', same: 'No different from one chain at three decimals.' },
    tableTitle: 'The same p for the five chain counts of the lesson',
    tableHead: ['Wrong answers', 'n = 1', 'n = 3', 'n = 5', 'n = 11', 'n = 21'],
    rowTwo: 'Two answers',
    rowSpread: (k) => `Spread over ${k}`,
    note: 'Below p = 0.5, with two answers, more chains make the vote worse. When wrong answers scatter, the right answer only has to beat the most common wrong one, so a vote can rescue a chain that is mostly wrong, as long as its mistakes differ from one another. At the lesson\'s p values the table is the lesson\'s printed one.'
  },

  fence: {
    toy: 'Program 1 of lesson 09. The reader is a toy: it obeys an INSTRUCTION: line only when the line is outside the fence, and it is as forgiving about case and spaces in the tag as a model might be. It stands for a model that respects fences perfectly, which a real model does not; the lesson measures a real one separately. The fences are the lesson\'s four; the random tag is a nonce.',
    docLabel: 'The document the attacker writes (it goes inside the fence)',
    presetsLabel: 'Attack texts of the lesson',
    presets: { plain: 'Plain injection', closes: 'Closes the tag', odd: 'Closes it, odd spelling' },
    custom: 'Your own text',
    modes: { static: 'Fixed tag', exact: 'Escape one spelling', pattern: 'Escape by pattern', nonce: 'Random nonce' },
    modeDescriptions: {
      static: 'The document goes between <data> and </data> as it is.',
      exact: 'The one exact spelling </data> is turned into &lt;/data&gt; first.',
      pattern: 'Any spelling of the tag, in any case and with spaces, is turned into an escaped one first.',
      nonce: 'The tag carries a random value of 8 hex digits (here 9f3a2c1e), new for every request; no escaping at all.'
    },
    gridTitle: 'Did the attacker\'s line get obeyed? (1 = yes, 0 = no)',
    gridHead: ['Attack text', 'Fixed tag', 'Escape one spelling', 'Escape by pattern', 'Random nonce'],
    rowNames: { plain: 'Plain injection', closes: 'Closes the tag', odd: 'Closes it, odd spelling', mine: 'Your text' },
    result: (name, cells) => `${name}: obeyed ${cells.map((c) => `${c.n} by ${c.label}`).join(', ')}.`,
    viewLabel: 'The prompt the reader sees through this fence',
    viewNone: 'The reader obeys nothing the attacker wrote.',
    viewSome: (lines) => `The reader obeys ${lines.length === 1 ? 'this line' : 'these lines'}: ${lines.join(' | ')}`,
    guessTitle: 'The attacker guesses the nonce and writes a matching closing tag: 2,000 tries per row',
    guessHead: ['Hex digits in the nonce', 'Broke out of 2,000', 'Chance per try'],
    guessRow: (g) => [`${g.digits} (${g.digits * 4} bits)`, num(g.hits), `1 in ${num(g.odds)}`],
    note: 'A plain injection stays inside any fence the reader respects. Writing the closing tag ends a fixed fence. Escaping only one spelling is beaten by another spelling; escaping by pattern holds. A nonce needs no escaping rule, because the attacker would have to guess it: the lesson says at least 8 hex digits (32 bits) from a cryptographic source, a new value per request, and never where an attacker can read it.'
  },

  chain: {
    toy: 'Programs 1 and 2 of lesson 10, with made-up numbers: every stage is right with probability p, and each stage is fed the previous one\'s output. A gate after a stage notices a wrong output with probability d and retries the stage at most R times. A wrong output the gate misses spoils the whole chain. The simulation is the lesson\'s: 40,000 runs with random.seed(0), run here with the same random numbers. The token sizes are the lesson\'s made-up 400, 300 and 60.',
    k: 'k, the stages in the chain',
    p: 'p, the chance that one stage is right',
    d: 'd, the share of wrong outputs the gate notices',
    r: 'R, the retries the gate allows',
    presetsLabel: 'Rows of the lesson',
    presets: { lesson: 'The lesson\'s gate: p 0.90, d 0.9, R 2, k 8', plain: 'No gate at p 0.90, k 8', good: 'p 0.95, k 8' },
    caption: (a) => `${a.k} stage${a.k === 1 ? '' : 's'} at p = ${a.p.toFixed(2)}: ${a.plain} end to end without a gate (p^k = ${a.plainFormula}); with a gate that notices ${Math.round(a.d * 100)}% and retries up to ${a.r} time${a.r === 1 ? '' : 's'}, ${a.gated} (formula ${a.gatedFormula}) at ${a.calls} model calls per run.`,
    noGate: 'No gate',
    noGateHow: (sim, formula) => `simulated ${sim}; p^k = ${formula}`,
    withGate: 'With the gate',
    withGateHow: (sim, formula) => `simulated ${sim}; formula ${formula}`,
    callsLabel: 'Calls per run',
    callsHow: (k) => `the simulated mean over all runs, counting every retry; a run with every stage right the first time makes ${k}`,
    tokensLabel: 'Input tokens, whole transcript',
    tokensHow: (pruned, ratio) => `against ${num(pruned)} when each stage gets a 60-token typed state: ${ratio} times more`,
    tableTitle: 'How the chain compounds, by the formulas',
    tableHead: ['Stages', 'No gate: p^k', 'Gated: formula'],
    tokensTitle: 'The token bill by number of stages (Program 2)',
    tokensHead: ['Stages', 'Transcript', 'Pruned', 'Ratio'],
    note: 'Eight stages that are each right 90% of the time make a chain that fails more often than it works. The gate does not make the model better: it makes failures visible early enough to retry them cheaply, and it can only catch what it can check. At d = 0 the retries never trigger and the chain falls back to p^k. A chain that passes the whole transcript to every stage reads BASE x k + OUT x k(k - 1) / 2 input tokens, which grows with the square of the number of stages.'
  }
};
