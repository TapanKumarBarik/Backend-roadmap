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
  }
};
