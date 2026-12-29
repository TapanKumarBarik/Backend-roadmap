// Lesson 10 of the LangChain and LangGraph track: a model that never stops, and what the recursion limit does to it. The graph counts a model call and a tool run as one step each, and every model call is
// sent the whole history, so the tokens sent are a first prompt a plus b per earlier lap. a and b are the lesson's own numbers: Program 2's stubborn model (a 4-token question, a 4-token answer from the tool)
// and the lab's lookup tool (a 3-token question, a 70-token paragraph). The six endings of Program 2 and its wall time are recorded results, not computed here.

export const SCENARIOS = [
  { id: 'typo', a: 4, b: 4 },
  { id: 'paragraph', a: 3, b: 70 }
];

/** The default recursion limit create_agent sets, in the lesson. */
export const DEFAULT_LIMIT = 9999;

/** Model calls made before GraphRecursionError at recursion limit `limit`: steps alternate model, tools, model, ..., so the odd steps are model calls. */
export const modelCalls = (limit) => Math.ceil(limit / 2);
/** Tool runs made before the error (the last requested tool run happens only when the limit is even). */
export const toolRuns = (limit) => Math.floor(limit / 2);

/** Tokens the j-th model call (j = 1, 2, ...) is sent: the question plus j - 1 laps of tool answers. */
export const promptAt = (j, { a, b }) => a + (j - 1) * b;
/** Tokens sent in all by `calls` model calls. */
export const totalSent = (calls, { a, b }) => calls * a + (b * calls * (calls - 1)) / 2;

/** What a run with a never-stopping model does at recursion limit `limit`. */
export function runaway(limit, scenario) {
  const calls = modelCalls(limit);
  return { calls, tools: toolRuns(limit), last: promptAt(calls, scenario), total: totalSent(calls, scenario), lastToolRan: limit % 2 === 0 };
}

/** The steps of a run, in order, for stepping through: step s (1 to `limit`) is a model call when s is odd and a tool run when it is even. */
export function steps(limit, scenario, upTo = limit) {
  const out = [];
  let sent = 0;
  for (let s = 1; s <= Math.min(limit, upTo); s += 1) {
    if (s % 2 === 1) {
      const j = (s + 1) / 2;
      sent += promptAt(j, scenario);
      out.push({ step: s, kind: 'model', lap: j, tokens: promptAt(j, scenario), sent });
    } else out.push({ step: s, kind: 'tools', lap: s / 2, tokens: 0, sent });
  }
  return out;
}

/** How many times more tokens the run sent when the number of model calls doubled. */
export const doubling = (calls, scenario) => totalSent(2 * calls, scenario) / totalSent(calls, scenario);

/** Program 2's seven endings, recorded: what happened to the same stubborn model under each limit. `result` is what the call returned or raised. */
export const ENDINGS = [
  { id: 1, key: 'default', result: 'RAISED GraphRecursionError', calls: 5000, tokens: 50010000, seconds: 78.4 },
  { id: 2, key: 'recursion8', result: 'RAISED GraphRecursionError', calls: 4, tokens: 40 },
  { id: 3, key: 'modelEnd', result: 'returned', calls: 3, tokens: 24, last: 'Model call limits exceeded: run limit (3/3)' },
  { id: 4, key: 'modelError', result: 'RAISED ModelCallLimitExceededError', calls: 3, tokens: 24 },
  { id: 5, key: 'toolContinue', result: 'RAISED GraphRecursionError', calls: 5, tokens: 84 },
  { id: 6, key: 'toolEnd', result: 'returned', calls: 3, tokens: 24, last: 'Tool call limit reached: run limit exceeded (3/2 calls).' },
  { id: 7, key: 'breaker', result: 'returned', calls: 3, tokens: 24, last: 'Stopped: the same call was made three times in a row: get_price.' }
];
