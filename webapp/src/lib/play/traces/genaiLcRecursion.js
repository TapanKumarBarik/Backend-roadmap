// Lesson 14 of the LangChain and LangGraph track: what the recursion limit counts. In a loop where one node runs per super-step, a super-step is a node run, and the limit caps node runs.
// Two loops, both computed the way the lesson measured them:
//  A. an agent that makes k tool calls and then answers (Program 2): agent, (tools, agent) k times, so r = 2k + 1 node runs, and the run finishes only when recursion_limit >= r + 1 (2k + 2);
//  B. an agent that never stops asking for tools (Programs 1 and 3, and lesson 11's lab): it runs `limit` node runs and raises GraphRecursionError, unless its agent node reads remaining_steps
//     and writes the final answer itself when remaining_steps <= threshold (the soft landing of Program 3).
// remaining_steps is limit - 1 on the first node run and 0 on the last run the limit allows (Program 1).

/** The default of langgraph 1.3.6, printed by Program 1: the run made 10,007 node runs before GraphRecursionError. */
export const DEFAULT_LIMIT = 10007;
/** Program 2's rows: tool calls k, and its smallest limits (2k + 2). */
export const PROGRAM2_KS = [0, 1, 2, 3, 5, 8];

/** Node runs that a loop of k tool calls then an answer needs. */
export const runsNeeded = (k) => 2 * k + 1;
/** The smallest recursion limit that lets it finish. */
export const smallestLimit = (k) => 2 * k + 2;

/** The node and the remaining_steps value of node run i (0-based) under a limit. The first node is the agent; the nodes alternate. */
export const runAt = (i, limit) => ({ i, node: i % 2 === 0 ? 'agent' : 'tools', remaining: limit - 1 - i });

/** Loop A: k tool calls then an answer, under `limit`. */
export function agentRun(k, limit) {
  const r = runsNeeded(k);
  const finished = limit >= r + 1;
  const ran = finished ? r : Math.min(limit, r);
  return { k, limit, needed: r, smallest: smallestLimit(k), ran, finished, outcome: finished ? 'answer' : 'GraphRecursionError', messages: finished ? r + 1 : null };
}

/**
 * Loop B: an agent that asks for a tool every time. `threshold` is null (no soft landing) or the remaining_steps value at which the agent node writes its own answer instead of calling the model.
 * An answer ends the run only if a step is left for END: the run needs r <= limit - 1 node runs, the same rule as loop A.
 */
export function neverStops(limit, threshold = null) {
  if (threshold != null) {
    for (let i = 0; i < limit; i += 2) {
      if (limit - 1 - i <= threshold) {
        const r = i + 1;
        if (r <= limit - 1) return { limit, threshold, ran: r, outcome: 'answer', messages: r + 1, lookups: Math.floor(i / 2), answeredAt: i };
        return { limit, threshold, ran: Math.min(limit, r), outcome: 'GraphRecursionError', messages: null, lookups: null, answeredAt: i };
      }
    }
  }
  return { limit, threshold, ran: limit, outcome: 'GraphRecursionError', messages: null, lookups: null, answeredAt: null };
}

/** How many node runs of each name there were among the first `ran` runs (agent first: the lesson 11 lab printed 13 write and 12 check for 25). */
export const split = (ran) => ({ agent: Math.ceil(ran / 2), tools: Math.floor(ran / 2) });
