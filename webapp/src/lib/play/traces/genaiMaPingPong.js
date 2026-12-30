// Lesson 03 of the Agent Orchestration and Multi-Agent Systems track: Program 3's supervisor loop that never ends, and the guard that ends it. Two scripted workers answer the same way every time (billing: "needs
// compliance sign-off", compliance: "needs billing figures first"). The naive supervisor routes to whichever worker the last answer mentions; the guarded one counts each (who is next, what was just said) pair
// and escalates the second time it sees one. The program's own logic, step by step, with no model: the lesson's workers are scripted too. Pure functions, no DOM.

export const REPLY = { billing: 'needs compliance sign-off', compliance: 'needs billing figures first' };
/** The recursion limit the lesson's program sets so that the demonstration is short. */
export const LIMIT = 25;
/** The default of the installed langgraph (1.3.6), which the lesson read from langgraph/_internal/_config.py. */
export const DEFAULT_LIMIT = 10007;

const route = (last) => (last.includes('compliance') ? 'compliance' : 'billing');
const pairOf = (next, last) => `${next} | ${last}`;

/**
 * One run, one entry per node run. mode 'naive' stops with the recursion error after `limit` node runs; mode 'guarded' counts the pairs and escalates the second time it sees one.
 * Each entry: n, node ('supervisor', 'billing', 'compliance', 'escalate'), line (the log line the lesson prints, or what the worker answered), last, seen (the guard's counts after this step) and the counts so far.
 */
export function run(mode, limit = LIMIT) {
  const steps = [];
  const counts = { supervisor: 0, billing: 0, compliance: 0, escalate: 0 };
  const seen = new Map();
  let last = '';
  let next = null;
  const push = (node, line, extra = {}) => {
    counts[node] += 1;
    steps.push({ n: steps.length + 1, node, line, last, counts: { ...counts }, seen: [...seen].map(([pair, count]) => ({ pair, count })), ...extra });
  };
  let status = 'running';
  while (status === 'running') {
    if (steps.length >= limit && mode === 'naive') { status = 'limit'; break; }
    // the supervisor decides
    if (!last) { next = 'billing'; push('supervisor', 'supervisor: start with billing'); }
    else {
      next = route(last);
      if (mode === 'guarded') {
        const pair = pairOf(next, last);
        seen.set(pair, (seen.get(pair) || 0) + 1);
        if (seen.get(pair) >= 2) {
          push('supervisor', `supervisor: no progress (${next} again with the same input), escalate`, { tripped: pair });
          push('escalate', 'escalated to a human with the full trace');
          status = 'escalated';
          break;
        }
      }
      push('supervisor', `supervisor: route to ${next}`);
    }
    if (mode === 'naive' && steps.length >= limit) { status = 'limit'; break; }
    // the worker answers
    last = REPLY[next];
    push(next, `${next} ran`, { answer: last });
  }
  return { mode, steps, status, counts: { ...counts }, lastFive: steps.slice(-5).map((s) => s.node) };
}
