// Lesson 14 (an agent design pattern catalog), Program 1: seven patterns on one constructed ticket, counted in model calls, tokens and critical-path seconds. Pure functions, no DOM.
// Which call waits for which is the shape of each pattern (the lesson's code). The token counts of each call are RECORDED from the lesson's run (tiktoken, cl100k_base, a stand-in tokenizer:
// a piece cannot ship a tokenizer); the clock is the lesson's virtual one, a call costs `base` seconds plus `perToken` per output token, and calls that do not wait for each other overlap.

export const CLOCK = { base: 0.8, perToken: 0.02 };

/** Each call: a name, the tokens it read and wrote (recorded), and the calls it waits for (indices into the list). */
export const PATTERNS = [
  { id: 'single', calls: [['draft', 27, 30, []]] },
  { id: 'chain', calls: [['extract', 27, 7, []], ['classify', 34, 1, [0]], ['draft', 9, 30, [1]]] },
  { id: 'routing', calls: [['classify', 27, 1, []], ['draft', 27, 30, [0]]] },
  { id: 'sections', calls: [['check', 27, 1, []], ['check', 27, 1, []], ['check', 27, 1, []], ['draft', 27, 30, [0, 1, 2]]] },
  { id: 'orchestrator', calls: [['split', 27, 18, []], ['draft', 4, 30, [0]], ['draft', 5, 30, [0]], ['draft', 3, 30, [0]], ['draft', 12, 30, [1, 2, 3]]] },
  { id: 'evaluator', calls: [['check', 81, 2, []], ['draft', 81, 30, [0]], ['check', 30, 1, [1]]] },
  { id: 'agent', calls: [['extract', 27, 7, []], ['classify', 28, 1, [0]], ['extract', 28, 7, [1]], ['classify', 28, 1, [2]]] }
].map((p) => ({ ...p, calls: p.calls.map(([name, tin, tout, after]) => ({ name, tin, tout, after })) }));

/** Schedules one pattern on a clock: every call starts when the last call it waits for ends. Returns the calls with start and end, the totals, and which calls lie on the critical path. */
export function schedule(pattern, clock = CLOCK) {
  const calls = [];
  pattern.calls.forEach((c, i) => {
    const start = c.after.length ? Math.max(...c.after.map((j) => calls[j].end)) : 0;
    calls.push({ ...c, index: i, start, end: start + clock.base + clock.perToken * c.tout });
  });
  const seconds = Math.max(...calls.map((c) => c.end));
  // walk back from the call that ends last, through the call each one waited for the longest
  const critical = new Set();
  let at = calls.findIndex((c) => c.end === seconds);
  while (at >= 0) {
    critical.add(at);
    const waits = calls[at].after;
    at = waits.length ? waits.reduce((best, j) => (calls[j].end > calls[best].end ? j : best), waits[0]) : -1;
  }
  const sequential = calls.reduce((s, c) => s + (c.end - c.start), 0);
  return {
    id: pattern.id, calls, critical,
    count: calls.length,
    tin: calls.reduce((s, c) => s + c.tin, 0),
    tout: calls.reduce((s, c) => s + c.tout, 0),
    seconds, sequential,
    saved: sequential - seconds
  };
}

export const allPatterns = (clock = CLOCK) => PATTERNS.map((p) => schedule(p, clock));
