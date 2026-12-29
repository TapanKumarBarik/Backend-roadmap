// Lesson 10 of the Retrieval-Augmented Generation track: Program 1's hybrid top 10 for "What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?" (the token count of each chunk was
// printed by the lesson), packed into a context budget with two loops, plus the log Program 2 printed for the refund question. The packing is computed here; the chunk sizes and Program 2's log are the
// lesson's recorded output (the sizes come from the Qwen tokenizer, which the piece does not run).

/** Program 1: every numbered line costs its chunk plus 4 tokens of "[n] " and a newline. */
export const WRAPPER = 4;
export const DEFAULT_BUDGET = 140;
/** The prompt with an empty context: system message, rule, the question and the chat template. */
export const FIXED_TOKENS = 66;

/** The ten chunks in the order the hybrid search returned them (rank 1 first), with the 70 characters the lesson printed. The one from a document that says "Status: draft, never published" is flagged. */
export const CHUNKS = [
  { id: 'plans.md:4', tokens: 32, text: 'SKU-ENT-2025 is the legacy Enterprise plan, closed to new customers: e' },
  { id: 'plans.md:3', tokens: 37, text: 'SKU-ENT-2026 is Enterprise: a 12 month term. Early cancellation before' },
  { id: 'changelog.md:2', tokens: 40, text: '2025-11-02, version 4.0: SKU-ENT-2026 introduced, SKU-ENT-2025 closed' },
  { id: 'plans.md:1', tokens: 23, text: 'SKU-STR-2024 is Starter: month to month, cancel at any time with no fe' },
  { id: 'plans.md:2', tokens: 32, text: 'SKU-PRO-2024 is Pro: month to month, cancel at any time with no fee, 6' },
  { id: 'billing_v1_DRAFT.md:1', tokens: 11, text: 'All plans carry a 0 percent early cancellation fee.', draft: true },
  { id: 'regions.md:1', tokens: 16, text: 'Moving to another region needs a new account and an export of the old' },
  { id: 'refunds.md:3', tokens: 11, text: 'Usage charges for API calls already made are not refunded.' },
  { id: 'webhooks.md:1', tokens: 20, text: 'After the fifth failure the endpoint is marked as disabled and an emai' },
  { id: 'changelog.md:1', tokens: 35, text: '2026-01-15, version 4.1: Pro plan limit raised from 300 to 600 request' }
];

/**
 * Walks the ranked chunks. `policy` is 'stop' (leave the loop at the first chunk that does not fit) or 'skip' (go on looking down the list); `dropDrafts` removes the chunk of a draft document before
 * it is counted, as Program 2's status filter does. Each step says what happened to one chunk: keep, skip, stop, drop, or unread (after a stop).
 */
export function pack(budget, policy, dropDrafts = false, chunks = CHUNKS) {
  let used = 0;
  let stopped = false;
  const picked = [];
  const steps = chunks.map((c, i) => {
    const cost = c.tokens + WRAPPER;
    const left = budget - used;
    let decision;
    if (stopped) decision = 'unread';
    else if (dropDrafts && c.draft) decision = 'drop';
    else if (used + cost > budget) {
      decision = policy === 'stop' ? 'stop' : 'skip';
      if (policy === 'stop') stopped = true;
    } else {
      decision = 'keep';
      used += cost;
      picked.push(c.id);
    }
    return { rank: i + 1, ...c, cost, left, decision, usedAfter: used };
  });
  return { steps, picked, used, budget };
}

/** What the loop of a policy looks like to the reader: the draft got in. */
export const hasDraft = (result) => result.picked.some((id) => CHUNKS.find((c) => c.id === id)?.draft);

/**
 * Program 2, recorded: the assembler's log for "How long do I have to ask for a refund?" with a budget of 160 tokens, where every chunk costs its tokens plus 8 for the wrapper. A chunk of a document
 * that says it is archived or a draft is dropped before it is counted (its size was not printed); the packing stops at the first chunk that does not fit.
 */
export const PROGRAM2 = {
  question: 'How long do I have to ask for a refund?',
  budget: 160,
  promptTokens: 237,
  log: [
    { id: 'refunds.md:1', decision: 'keep', cost: 28 },
    { id: 'refunds_archive.md:1', decision: 'drop', why: 'Status: archived.' },
    { id: 'changelog.md:0', decision: 'keep', cost: 51 },
    { id: 'retention.md:0', decision: 'keep', cost: 28 },
    { id: 'refunds.md:3', decision: 'keep', cost: 19 },
    { id: 'billing_v1_DRAFT.md:2', decision: 'drop', why: 'Status: draft, never published.' },
    { id: 'support.md:1', decision: 'keep', cost: 32 },
    { id: 'refunds_archive.md:2', decision: 'drop', why: 'Status: archived.' },
    { id: 'retention.md:2', decision: 'stop', cost: 24 }
  ]
};

/** The tokens the kept chunks of Program 2 used and what was left when the next one did not fit. */
export function program2Totals(p = PROGRAM2) {
  const used = p.log.filter((r) => r.decision === 'keep').reduce((a, r) => a + r.cost, 0);
  return { used, left: p.budget - used, kept: p.log.filter((r) => r.decision === 'keep').length, dropped: p.log.filter((r) => r.decision === 'drop').length };
}
