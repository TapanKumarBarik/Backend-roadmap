// Lesson 15 of the Agent Orchestration track (multi-agent failure modes): Program 4's planner that splits its task into b parts down to depth d, every call paid from a shared ledger, and Lab step 2's
// three ways of handling a refusal (refuse, degrade, share the budget). The walk is the lesson's own depth-first walk, scripted and deterministic: nothing is recorded, everything is computed here.

export const STRATEGIES = ['refuse', 'degrade', 'share'];

const sum = (b, upTo) => { let t = 0; for (let i = 0; i <= upTo; i += 1) t += b ** i; return t; };

/** The calls of a tree with no limit: 1 + b + b^2 + ... + b^d. */
export const treeCalls = (b, d) => sum(b, d);

/**
 * Walks the tree depth-first as Program 4 and Lab step 2 do. `maxCalls` and `maxDepth` are limits (0 means none). With 'refuse', a call the ledger refuses returns nothing; with 'degrade', an agent that cannot
 * afford its b children does the work itself in one coarse step; with 'share', each agent pays one call and hands each child an equal share of what is left of `maxCalls` (the depth limit is not used).
 * Returns the calls paid, the leaves (an agent that did the work, coarse or not), the refusals, the share of the b^d smallest pieces some leaf answered, and the calls paid at each depth.
 */
export function plan({ b, d, maxCalls = 0, maxDepth = 0, strategy = 'refuse' }) {
  const byDepth = new Array(d + 1).fill(0);
  const wanted = b ** d;
  if (strategy === 'share' && maxCalls > 0) {
    let calls = 0;
    let covered = 0;
    let leaves = 0;
    const walk = (depth, budget) => {
      calls += 1;
      byDepth[depth] += 1;
      const share = Math.floor((budget - 1) / b);
      if (depth < d && share >= 1) for (let i = 0; i < b; i += 1) walk(depth + 1, share);
      else { covered += b ** (d - depth); leaves += 1; }
    };
    walk(0, maxCalls);
    return { calls, leaves, refused: 0, coverage: covered / wanted, byDepth, wanted };
  }
  if (maxCalls === 0) {
    // no call limit: only a depth limit can refuse, and the tree is a sum of powers, so it is not walked (b^d can be millions)
    const cap = maxDepth > 0 && strategy !== 'share' ? Math.min(d, maxDepth) : d;
    for (let i = 0; i <= cap; i += 1) byDepth[i] = b ** i;
    const full = cap === d;
    return { calls: sum(b, cap), leaves: full ? wanted : 0, refused: full ? 0 : b ** (cap + 1), coverage: full ? 1 : 0, byDepth, wanted };
  }
  let calls = 0;
  let refused = 0;
  let covered = 0;
  let leaves = 0;
  const degrade = strategy === 'degrade';
  const walk = (depth) => {
    if ((calls >= maxCalls) || (maxDepth > 0 && depth > maxDepth)) { refused += 1; return; }
    calls += 1;
    byDepth[depth] += 1;
    const left = maxCalls - calls;
    if (depth < d && !(degrade && left < b)) for (let i = 0; i < b; i += 1) walk(depth + 1);
    else { leaves += 1; covered += b ** (d - depth); }
  };
  walk(0);
  return { calls, leaves, refused, coverage: covered / wanted, byDepth, wanted };
}

/** The rows the lesson printed, each as the settings that produce it and the numbers the lesson printed for them. */
export const LESSON_ROWS = [
  { id: 'p4-none-44', program: 'Program 4', label: 'no budget', set: { b: 4, d: 4 }, calls: 341, leaves: 256, refused: 0 },
  { id: 'p4-none-46', program: 'Program 4', label: 'no budget', set: { b: 4, d: 6 }, calls: 5461, leaves: 4096, refused: 0 },
  { id: 'p4-none-2-10', program: 'Program 4', label: 'no budget', set: { b: 2, d: 10 }, calls: 2047, leaves: 1024, refused: 0 },
  { id: 'p4-calls-30', program: 'Program 4', label: 'max_calls=30', set: { b: 4, d: 4, maxCalls: 30 }, calls: 30, leaves: 20, refused: 11 },
  { id: 'p4-depth-2', program: 'Program 4', label: 'max_depth=2', set: { b: 4, d: 4, maxDepth: 2 }, calls: 21, leaves: 0, refused: 64 },
  { id: 'p4-both', program: 'Program 4', label: 'max_calls=30 and max_depth=3', set: { b: 4, d: 6, maxCalls: 30, maxDepth: 3 }, calls: 30, leaves: 0, refused: 91 },
  { id: 'l2-refuse-30', program: 'Lab step 2', label: 'refuse, max_calls=30', set: { b: 4, d: 4, maxCalls: 30, strategy: 'refuse' }, calls: 30, leaves: 20, coverage: '0.078', refused: 11 },
  { id: 'l2-degrade-30', program: 'Lab step 2', label: 'degrade, max_calls=30', set: { b: 4, d: 4, maxCalls: 30, strategy: 'degrade' }, calls: 30, leaves: 21, coverage: '0.094', refused: 7 },
  { id: 'l2-refuse-100', program: 'Lab step 2', label: 'refuse, max_calls=100', set: { b: 4, d: 4, maxCalls: 100, strategy: 'refuse' }, calls: 100, leaves: 73, coverage: '0.285', refused: 9 },
  { id: 'l2-degrade-100', program: 'Lab step 2', label: 'degrade, max_calls=100', set: { b: 4, d: 4, maxCalls: 100, strategy: 'degrade' }, calls: 100, leaves: 74, coverage: '0.312', refused: 5 },
  { id: 'l2-share-30', program: 'Lab step 2', label: 'share, total budget 30', set: { b: 4, d: 4, maxCalls: 30, strategy: 'share' }, calls: 21, coverage: '1.000' },
  { id: 'l2-share-100', program: 'Lab step 2', label: 'share, total budget 100', set: { b: 4, d: 4, maxCalls: 100, strategy: 'share' }, calls: 85, coverage: '1.000' }
];
