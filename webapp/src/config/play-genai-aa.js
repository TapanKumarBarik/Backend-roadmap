// The words of four pieces of the Agent Orchestration and Multi-Agent Systems track, lessons 08 to 16 (lib/play/widgets/genaiMa{Board,Vote,Shapes,Fanout}.js, group "genaiaa"): one lost flag and the
// three write rules of a shared board, what a majority of n calls buys, the cost of seven orchestration shapes, and a planner that spawns planners under a budget. Loaded with the piece, never from the
// first-page bundle. Every figure a piece shows is the lesson's own printed output, a recorded run labelled as one, or computed in the piece; none is written here.

export const PLAY_GENAI_AA = {
  board: {
    label: 'Two agents, one record, three write rules, one step at a time',
    unit: 'Step',
    toy: 'The worked example of lesson 08: order O-77 with fraud_flag false and refund_status pending, an agent that sets the flag and an agent that approves the refund, both starting from the same read. The order of the two writes is scripted here; in a real run it depends on timing, which is why the lesson ran each rule 400 times.',
    ruleLabel: 'How a write is done',
    rules: { blind: 'Put the whole record back', fields: 'Write only the fields the agent owns', cas: 'Compare the version, retry if it moved' },
    orderLabel: 'Who writes first',
    order: { fraud: 'The fraud agent writes first', billing: 'The billing agent writes first' },
    head: ['', 'fraud_flag', 'refund_status', 'version'],
    rows: { board: 'The board', fraud: 'Fraud agent holds', billing: 'Billing agent holds' },
    none: '-',
    changed: 'changed',
    who: { fraud: 'The fraud agent', billing: 'The billing agent' },
    whoShort: { fraud: 'fraud', billing: 'billing' },
    field: { fraud: 'fraud_flag', billing: 'refund_status' },
    values: { fraud_flag: { true: 'true', false: 'false' }, refund_status: { approved: 'approved', pending: 'pending' } },
    start: 'Order O-77 is on the board at version 0: fraud_flag false, refund_status pending. Nothing has been written yet.',
    read: 'Both agents read the record at version 0, then work for a few milliseconds (a tool call). The fraud agent\'s copy now says fraud_flag true and the billing agent\'s says refund_status approved. Each did its job correctly.',
    write: {
      blind: (w, other, n, first) => (first
        ? `${w} puts its whole copy back as version ${n}. The board now has its change.`
        : `${w} puts its whole copy back as version ${n}. The copy was read before ${other.toLowerCase()} wrote, so the other field goes back to its old value. No error is raised.`),
      fields: (w, other, n, first, field) => `${w} writes only ${field}, as version ${n}.${first ? '' : ' The other field is not touched, so both changes are on the board.'}`,
      cas: (w, other, n, first, field) => `${w} commits ${field} as version ${n}: the board was still at the version it read, so the check passes.`
    },
    refused: (w, held, now) => `${w} tries to commit against version ${held}, but the board is at version ${now}. The write is refused and nothing on the board changes.`,
    reread: (w) => `${w} re-reads the board and applies its own field on top of the new copy.`,
    keptBoth: (v) => ` Final board at version ${v}: both changes are kept.`,
    lostOne: (field, back) => ` Final board: ${field} is back to ${back}. One change is gone and nothing says so.`,
    recordedTitle: 'Recorded run: Program 1, 400 trials per rule on real threads',
    recordedNote: 'Each trial waits 0 to 4 ms between read and write. These counts depend on thread timing, so they are fixed here and not recomputed. Another run of the same program gave 220 and 178 for the blind rule, with 2 trials in which both survived.',
    p1Head: ['Rule', 'Flag lost', 'Decision lost', 'Both kept'],
    p1Rule: { blind: 'blind', fields: 'fields', cas: 'cas' },
    p1Cell: (n, total) => `${n} of ${total}`,
    p2Title: 'Recorded run: Program 2, K writers add 10 to one SQLite row, 25 times each',
    p2Head: ['Write', 'K', 'Should be', 'Board says', 'Lost', 'Attempts', 'Per commit'],
    p2Mode: { blind: 'blind', cas: 'cas' },
    p2Note: 'The blind board says 250 whatever K is (the lesson\'s Lab step 3 shows why: the writers ran in lockstep, so each round advanced the value once). The version check is exact, and its price is the attempts column: with eight writers 581 attempts did the work of 200.',
    labTitle: 'What the retries cost when each attempt is a model call (Lab step 1, recorded attempts)',
    thinkLabel: 'Tokens of one think step',
    labHead: ['Design', 'K', 'Steps needed', 'Steps run', 'Wasted steps', 'Wasted tokens'],
    labDesign: { cas: 'one row, version check', own: 'one row per agent' },
    labNote: 'The lesson assumed 800 tokens a step, a constructed number: set it to your own. The attempt counts are a recorded run and differ from Program 2\'s (611 against 581) because thread timing differs between runs.'
  },
  vote: {
    toy: 'Program 1 of lesson 09, computed here: the chance that a majority of n calls is right on a question with two answers, when the calls are independent given the question. What changes between the rows is how much the questions differ in difficulty. It says nothing about any real model; the last table is the lesson\'s measurement of one.',
    nLabel: 'Calls in the vote (n, odd)',
    qLabel: 'Every question alike: chance one call is right',
    shareLabel: 'Share of questions that are easy',
    easyLabel: 'Chance one call is right on an easy question',
    hardLabel: 'Chance one call is right on a hard question',
    pct: (x) => `${Math.round(x * 100)}%`,
    resetLabel: 'The lesson\'s settings',
    title: 'The chance the majority is right, from the arithmetic',
    head: (n) => ['Questions', 'n = 1', 'n = 3', 'n = 5', 'n = 9', `Your n = ${n}`],
    sets: {
      alike: (q) => `All alike, q = ${q}`,
      mild: 'Mild spread of q (Beta(15, 5), about 0.09)',
      wide: 'Wide spread of q (Beta(3, 1), 12.5% below 0.5)',
      two: (share, easy, hard, mean) => `${share} easy at ${easy}, the rest at ${hard} (average ${mean})`
    },
    caption: (n, mean, one, vote) => `Two kinds of question, average ${mean}: one call is right ${one} percent of the time and a majority of ${n} is right ${vote} percent. ${Number(vote) < Number(one) ? 'The vote is worse than one call.' : Number(vote) > Number(one) ? 'The vote is better than one call.' : 'The vote is no better than one call.'}`,
    note: 'Each cell is the average of the majority\'s chance over the questions. A vote makes a question\'s typical answer nearly certain: where that answer is right the vote helps, where it is wrong it does not, and when hard questions are common enough the vote loses to a single call.',
    recordedTitle: 'Recorded run: Program 3, Qwen2.5-0.5B-Instruct on 40 constructed arithmetic questions, 9 samples each at temperature 0.7',
    recordedHead: ['', 'n = 1', 'n = 3', 'n = 5', 'n = 9'],
    recordedRows: { independent: 'Independence from the same average (70.0%)', measured: 'Measured majority of n sampled calls' },
    recordedFact: (s) => `Of the ${s.never + s.some + s.most + s.always} questions, ${s.always} were right in all nine samples and ${s.never} in none, so for ${s.always + s.never} of them every sample agreed on whether the answer was right and a vote had nothing to change. The wrong answers fell on the same questions (phi 0.85, 0 means unrelated).`,
    recordedLoss: (pass, vote) => `Some sample was right on ${pass} of 40 questions; the majority of nine was right on ${vote}.`
  },
  shapes: {
    toy: 'The Worked Example and Program 2 of lesson 14, computed here: a task of k independent subtasks, one model call of real work each. It prices the coordination structure and nothing else: no tool calls, no retries, and nothing about which shape gives a better answer. The seconds per call and the success per call are settings, not measurements of any model, and the calls are assumed independent.',
    kLabel: 'Subtasks (k)',
    secondsLabel: 'Seconds per call (a setting)',
    p1Label: 'Success of one call, first column',
    p2Label: 'Success of one call, second column',
    resetLabel: 'The lesson\'s settings',
    names: { single: 'single agent', pipeline: 'pipeline', fanout: 'fan-out + aggregate', orchestrator: 'orchestrator-workers', supervisor: 'supervisor', groupchat: 'group chat + selector', swarm: 'swarm (handoffs)' },
    pct: (x) => `${Math.round(x * 100)}%`,
    caption: (k, lo, fewest, hi, most) => `At k = ${k} the fewest levels are ${lo} (${fewest.join(', ')}) and the most are ${hi} (${most.join(', ')}). A level is a group of calls that cannot start before an earlier one ends.`,
    countsTitle: 'Calls, levels and prompt tokens',
    countsHead: ['Shape', 'Calls', 'Levels', 'Prompt tokens, recorded'],
    noTokens: 'not counted',
    tokensNote: (ks) => `The prompt tokens are Program 1's recorded run (the cl100k_base tokenizer on its fixed prompts); the lesson counted k = ${ks.join(', ')} only, so other k show no figure. Short fixed prompts make the absolute numbers mean little: read the growth.`,
    budgetTitle: 'Waiting time and the chance that every call succeeds',
    budgetHead: (p1, p2) => ['Shape', 'Seconds', `All ok at ${p1}`, `All ok at ${p2}`, 'Per-call success for 90%'],
    budgetNote: 'Seconds are levels times seconds per call: calls in one level run together. The last column is 0.9 raised to 1 / calls, the success each call needs for a 90 percent chance that all of them succeed. Real failures are correlated, so this is a floor for how fast confidence falls, not a forecast.',
    growthTitle: 'Prompt tokens as k doubles (recorded run)',
    growthHead: ['Shape', ...[2, 4, 8, 16, 32].map((k) => `k = ${k}`)],
    growthNote: 'Under each total, x and the ratio of it to the total before it. A linear design would show x 2.00 every time; fan-out and orchestrator-workers approach it from below, and the designs that re-read a shared history approach x 4.00, which is what quadratic means.',
    ratio: (r) => `x ${r}`
  }
};
