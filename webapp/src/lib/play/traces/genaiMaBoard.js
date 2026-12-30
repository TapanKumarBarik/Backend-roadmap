// Lesson 08 of the Agent Orchestration track (shared state and blackboards): the worked example "one lost flag" and what the three write rules of Program 1 do to it, as a scripted
// interleaving (computed here, nothing random), beside the numbers the lesson's threaded runs printed (recorded, never recomputed: they depend on thread timing).

export const RULES = ['blind', 'fields', 'cas'];
export const WRITERS = ['fraud', 'billing'];

/** The board of order O-77 before anyone writes. */
export const START = { fraud_flag: false, refund_status: 'pending', version: 0 };

/** What each agent holds after it has read version 0 and done its own work: the fraud agent set the flag, the billing agent approved the refund. */
const OWN = { fraud: { fraud_flag: true }, billing: { refund_status: 'approved' } };
const FIELD = { fraud: 'fraud_flag', billing: 'refund_status' };

const copy = (o) => ({ ...o });

/**
 * The steps of one interleaving: both agents read at version 0, then `first` writes, then the other tries. `rule` is 'blind' (put the whole record back), 'fields' (write only the field the agent
 * owns) or 'cas' (commit only if the version has not moved; otherwise re-read, re-apply the own field and try again). Each step has the board, what each agent holds, and an `event`.
 */
export function interleave(rule, first = 'fraud') {
  const second = first === 'fraud' ? 'billing' : 'fraud';
  const steps = [];
  let board = copy(START);
  const held = { fraud: null, billing: null };
  const push = (event, who = null, extra = {}) => steps.push({ event, who, board: copy(board), held: { fraud: held.fraud && copy(held.fraud), billing: held.billing && copy(held.billing) }, ...extra });
  push('start');
  for (const w of WRITERS) held[w] = { ...copy(START), ...OWN[w] };
  push('read');
  const put = (w) => {
    if (rule === 'blind') board = { fraud_flag: held[w].fraud_flag, refund_status: held[w].refund_status, version: board.version + 1 };
    else board = { ...board, [FIELD[w]]: held[w][FIELD[w]], version: board.version + 1 };
  };
  put(first);
  push('write', first);
  if (rule === 'cas') {
    const stale = held[second].version !== board.version;
    push(stale ? 'refused' : 'write', second, { staleVersion: held[second].version });
    held[second] = { ...copy(board), [FIELD[second]]: held[second][FIELD[second]] };
    push('reread', second);
    put(second);
    push('write', second);
  } else {
    put(second);
    push('write', second);
  }
  const final = steps[steps.length - 1].board;
  return { rule, first, second, steps, final, lost: lostChanges(final) };
}

/** Which of the two changes is missing from a final board. */
export function lostChanges(board) {
  const lost = [];
  if (board.fraud_flag !== true) lost.push('fraud_flag');
  if (board.refund_status !== 'approved') lost.push('refund_status');
  return lost;
}

/** Program 1 as printed: 400 trials per rule on real threads, random 0 to 4 ms between each read and write. A recorded run, never recomputed. */
export const PROGRAM1 = {
  trials: 400,
  rows: [
    { rule: 'blind', fraudLost: 231, refundLost: 169, both: 0 },
    { rule: 'fields', fraudLost: 0, refundLost: 0, both: 400 },
    { rule: 'cas', fraudLost: 0, refundLost: 0, both: 400 }
  ],
  earlier: { fraudLost: 220, refundLost: 178, both: 2 }
};

/** Program 2 as printed: K threads each add 10, 25 times, to one SQLite row. Recorded; the attempts depend on timing. */
export const PROGRAM2 = {
  each: 25,
  add: 10,
  rows: [
    { mode: 'blind', K: 1, final: 250, attempts: 25, conflicts: 0 },
    { mode: 'blind', K: 2, final: 250, attempts: 50, conflicts: 0 },
    { mode: 'blind', K: 4, final: 250, attempts: 100, conflicts: 0 },
    { mode: 'blind', K: 8, final: 250, attempts: 200, conflicts: 0 },
    { mode: 'cas', K: 1, final: 250, attempts: 25, conflicts: 0 },
    { mode: 'cas', K: 2, final: 500, attempts: 84, conflicts: 34 },
    { mode: 'cas', K: 4, final: 1000, attempts: 248, conflicts: 148 },
    { mode: 'cas', K: 8, final: 2000, attempts: 581, conflicts: 381 }
  ]
};

/** What a row of Program 2 adds up to: the value the board should hold, how many updates were lost, and attempts per commit. */
export function program2Facts(row, p = PROGRAM2) {
  const expected = row.K * p.each * p.add;
  return { expected, lost: (expected - row.final) / p.add, perCommit: row.attempts / (row.K * p.each) };
}

/** Lab step 1 as printed: the attempts of a shared row with a compare-and-swap and of one row per agent (25 updates each), a recorded run. */
export const LAB1 = {
  each: 25,
  rows: [
    { design: 'cas', K: 2, attempts: 80 },
    { design: 'cas', K: 8, attempts: 611 },
    { design: 'own', K: 2, attempts: 50 },
    { design: 'own', K: 8, attempts: 200 }
  ]
};
export const THINK_TOKENS = 800;

/** Wasted think steps and tokens of a Lab step 1 row at `think` tokens per step (the lesson assumed 800, a constructed number). */
export function wasted(row, think = THINK_TOKENS, lab = LAB1) {
  const steps = row.attempts - row.K * lab.each;
  return { steps, tokens: steps * think, needed: row.K * lab.each };
}
