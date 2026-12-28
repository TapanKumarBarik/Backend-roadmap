// Lesson 07 (agents): Program 1's run_agent with its six guards and the scripted policies, replayed one turn at a time, and Program 2's arithmetic of long runs. A port of the Python, line for
// line where it matters: the token count is the lesson's crude characters / 4, the history is the same string, and the observation "shape" is the text with its digits blanked.

export const DOCS = {
  d1: 'The Brindle API allows 600 requests per minute on the Pro plan.',
  d2: 'Error ERR_4092 means the rate limit was exceeded.',
  d3: 'Refunds are paid within 7 business days.',
  d4: 'Request logs are kept for 90 days.'
};
export const DEFAULTS = { maxSteps: 6, maxTokens: 2000, maxSeconds: 30, repeatLimit: 3, stallLimit: 3, errorLimit: 3, stepSeconds: 1 };
export const TASK = 'Answer the support question.';
export const GUARDS = ['repeated_call', 'error_streak', 'no_progress', 'token_budget', 'time_budget', 'max_steps'];

/** Python's len(text) // 4, at least 1. */
export const estTokens = (text) => Math.max(1, Math.floor([...text].length / 4));
/** json.dumps of a flat object, with Python's separators (and its sort_keys when asked). */
export function pyJson(obj, sort = false) {
  const keys = sort ? Object.keys(obj).sort() : Object.keys(obj);
  return `{${keys.map((k) => `${JSON.stringify(k)}: ${JSON.stringify(obj[k])}`).join(', ')}}`;
}
const words = (s) => s.toLowerCase().match(/[a-z0-9_]+/g) || [];

function search(query) {
  const q = new Set(words(query).filter((w) => w.length > 3));
  const scored = Object.entries(DOCS).map(([k, v]) => [words(v).filter((w, i, a) => a.indexOf(w) === i).filter((w) => q.has(w)).length, k]);
  scored.sort((a, b) => (b[0] - a[0]) || (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0)); // reverse=True on (count, id)
  const hits = scored.slice(0, 2).filter(([n]) => n > 0).map(([, k]) => `${k}: ${DOCS[k]}`);
  return hits.join('\n') || 'no results';
}
const page = (n) => `page ${n}: no more results`;
const big = (n) => Array.from({ length: 400 }, (_, i) => 'abcdefghij'[(n + i) % 10].repeat(3)).join(' ');
const TOOLS = {
  search: (a) => search(a.query),
  page: (a) => page(a.n),
  big: (a) => big(a.n),
  fail: () => { throw new Error('HTTP 503'); }
};

const act = (action, args) => ({ thought: `call ${action}`, action, args });
const final = (text) => ({ thought: 'done', action: 'final', args: { text } });

/** The scripted policies of Program 1 and of the lab: a plain function of (steps so far, must_answer). */
export const POLICIES = {
  good: (steps) => (steps.length < 2 ? [act('search', { query: 'requests per minute' }), act('search', { query: 'ERR_4092 error' })][steps.length] : final('Pro allows 600 requests per minute; ERR_4092 means the limit was exceeded.')),
  same_call: (steps, must) => (must ? final('I could not finish.') : act('search', { query: 'refund window' })),
  new_args_same_result: (steps, must) => (must ? final('I could not finish.') : act('page', { n: steps.length + 1 })),
  never_done: (steps, must) => (must ? final('Partial answer from what was found: refunds take 7 business days.') : act('search', { query: ['requests', 'refunds', 'error', 'limit', 'business', 'plan'][steps.length % 6] })),
  eats_context: (steps) => act('big', { n: steps.length }),
  flaky: (steps) => act('fail', { n: steps.length }),
  patient: (steps) => (steps.length === 4 ? final(`Found it after ${steps.length} searches.`) : act('search', { query: ['enterprise price', 'enterprise cost', 'gold tier', 'refunds business'][steps.length] }))
};

/** The scenarios of Program 1's table (and the lab's patient run): the policy and the settings that differ from the defaults. */
export const SCENARIOS = [
  { id: 'finishes', policy: 'good', set: {} },
  { id: 'same_call', policy: 'same_call', set: {} },
  { id: 'new_args', policy: 'new_args_same_result', set: {} },
  { id: 'never', policy: 'never_done', set: {} },
  { id: 'huge', policy: 'eats_context', set: { maxTokens: 1500 } },
  { id: 'failing', policy: 'flaky', set: {} },
  { id: 'slow', policy: 'never_done', set: { stepSeconds: 12 } },
  { id: 'patient', policy: 'patient', set: {} }
];

/**
 * run_agent, one frame per model turn. Each frame says what the model asked for, what the tools returned, and how every guard stood (state: 'ok', 'fired', or 'skipped' when an earlier guard had
 * already ended the turn). Returns { stop, answer, steps, tokensSent, seconds, frames }.
 */
export function runAgent(policyName, opts = {}) {
  const { maxSteps, maxTokens, maxSeconds, repeatLimit, stallLimit, errorLimit, stepSeconds } = { ...DEFAULTS, ...opts };
  const policy = POLICIES[policyName];
  const steps = [];
  const seen = {};
  const shapes = [];
  const frames = [];
  let errors = 0;
  let sent = 0;
  let t = 0;
  const reserve = estTokens(TASK) + 200;
  const history = () => TASK + steps.map((s) => s.thought + s.action + pyJson(s.args) + s.observation).join('');
  const result = (stop, answer, frame) => {
    frame.stop = stop; frame.answer = answer; frame.sentTotal = sent; frame.seconds = t;
    frames.push(frame);
    return { stop, answer, steps: steps.length, tokensSent: sent, seconds: t, frames };
  };
  for (let n = 1; n <= maxSteps + 1; n += 1) {
    const must = n === maxSteps + 1;
    const prompt = estTokens(history());
    sent += prompt;
    const d = policy(steps, must);
    t += stepSeconds;
    const frame = { n, must, prompt, decision: d, observation: null, guards: GUARDS.map((id) => ({ id, state: 'skipped', value: null, limit: null })), stop: null, answer: null, sentTotal: sent, seconds: t, stepsDone: steps.length };
    const g = (id) => frame.guards.find((x) => x.id === id);
    const set = (id, state, value, limit) => Object.assign(g(id), { state, value, limit });
    if (d.action === 'final') {
      if (must) set('max_steps', 'fired', steps.length, maxSteps);
      return result(must ? 'max_steps' : 'final_answer', d.args.text, frame);
    }
    const key = `${d.action} ${pyJson(d.args, true)}`;
    seen[key] = (seen[key] || 0) + 1;
    if (seen[key] >= repeatLimit) { set('repeated_call', 'fired', seen[key], repeatLimit); return result('repeated_call', null, frame); }
    set('repeated_call', 'ok', seen[key], repeatLimit);
    let obs;
    try { obs = TOOLS[d.action](d.args); } catch (e) { obs = `ERROR ${e.message}`; }
    errors = obs.startsWith('ERROR') ? errors + 1 : 0;
    steps.push({ thought: d.thought, action: d.action, args: d.args, observation: obs });
    shapes.push(obs.replace(/\d+/g, '#'));
    frame.observation = obs; frame.stepsDone = steps.length;
    let run = 0;
    while (run < shapes.length && shapes[shapes.length - 1 - run] === shapes[shapes.length - 1]) run += 1;
    const need = history();
    const tokens = estTokens(need) + reserve;
    const checks = [['error_streak', errors, errorLimit, errors >= errorLimit], ['no_progress', run, stallLimit, shapes.length >= stallLimit && run >= stallLimit], ['token_budget', tokens, maxTokens, tokens > maxTokens], ['time_budget', t, maxSeconds, t >= maxSeconds]];
    for (const [id, value, limit, hit] of checks) {
      set(id, hit ? 'fired' : 'ok', value, limit);
      if (hit) return result(id, null, frame);
    }
    set('max_steps', 'ok', steps.length, maxSteps);
    frames.push(frame);
  }
  const last = frames[frames.length - 1];
  last.stop = 'max_steps'; last.answer = null;
  last.guards.find((x) => x.id === 'max_steps').state = 'fired';
  return { stop: 'max_steps', answer: null, steps: steps.length, tokensSent: sent, seconds: t, frames };
}

/** The probability that all n steps are right when each is right with probability p. */
export const runSuccess = (p, n) => p ** n;
/** Steps until the run is more likely wrong than right: ceil(ln 0.5 / ln p). */
export const halfLife = (p) => Math.ceil(Math.log(0.5) / Math.log(p));
/** Tokens sent by n steps of a loop that re-sends its history: n S + d n (n - 1) / 2. */
export const sentTokens = (S, d, n) => n * S + (d * n * (n - 1)) / 2;
/** The most steps whose total tokens sent stay within the budget (at least 1, as in the lesson's loop). */
export function stepsWithin(S, d, budget) {
  let n = 1;
  while (sentTokens(S, d, n + 1) <= budget && n < 100000) n += 1;
  return n;
}
