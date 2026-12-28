// Lesson 13 (human-in-the-loop patterns): Program 1's loop with a risk-tiered approval gate (the scripted stand-in policy, the scripted reviewer, the tools that only append to lists) and
// Program 3's constructed day of 1,000 tool calls priced in reviewer time. Pure functions, no DOM. The day uses CPython's random.Random(11) from genaiPyRandom.js, so it is the lesson's day.
import { pyRandom } from './genaiPyRandom.js';

/** json.dumps as Python writes it: ", " and ": " separators, and a float with no fraction keeps its ".0" (every number in Program 1's arguments is a float). */
export function pyDumps(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? `${value}.0` : String(value);
  if (typeof value === 'string') return JSON.stringify(value);
  return `{${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${pyDumps(v)}`).join(', ')}}`;
}

export const TIERS = ['read', 'medium', 'high'];
export const REFUND_LIMIT = 50;

/** The gate's rule, in code: Program 1's risk(). A refund above `limit` is high, a smaller one medium; a tool nobody classified is high. */
export function risk(action, args, limit = REFUND_LIMIT) {
  if (action === 'lookup_order') return 'read';
  if (action === 'refund') return args.amount > limit ? 'high' : 'medium';
  if (action === 'send_email') return 'high';
  return 'high';
}

/** The scripted human: denies a refund above 100 with a reason the model can read, approves everything else. */
export function reviewer(action, args) {
  if (action === 'refund' && args.amount > 100) return { decision: 'deny', reason: 'refunds above 100 need a manager; offer at most 100' };
  return { decision: 'approve' };
}

/** The scripted stand-in for the model: from how many tool messages there are, and what the last one said, to the next action. */
function scriptedPolicy(toolCount, last) {
  if (toolCount === 0) return { thought: 'look at the order first', action: 'lookup_order', args: { order_id: '1042' } };
  if (toolCount === 1) return { thought: 'customer asked for a full refund of 120', action: 'refund', args: { order_id: '1042', amount: 120 } };
  if (toolCount === 2 && last.startsWith('DENIED')) return { thought: 'the reviewer capped it at 100, so refund 100', action: 'refund', args: { order_id: '1042', amount: 100 } };
  if (toolCount === 3) return { thought: 'tell the customer', action: 'send_email', args: { to: 'ana@example.test', body: 'We refunded 100.00 of your 120.00 order.' } };
  return { thought: 'done', action: 'finish', args: { answer: 'refunded 100.00 and told the customer' } };
}

/** Program 1's run_agent: the steps (what was proposed, its tier, whether a person was asked, what they said, what ran, and the ledger and outbox afterwards) and how often the reviewer was asked. */
export function runAgent(limit = REFUND_LIMIT, maxSteps = 8) {
  const order = { total: 120, refunded: 0 };
  const ledger = [];
  const outbox = [];
  const steps = [];
  let toolCount = 0;
  let last = '';
  let asked = 0;
  for (let i = 0; i < maxSteps; i += 1) {
    const act = scriptedPolicy(toolCount, last);
    if (act.action === 'finish') {
      steps.push({ ...act, tier: null, asked: false, verdict: null, ran: false, observation: act.args.answer, ledger: [...ledger], outbox: outbox.length });
      break;
    }
    const tier = risk(act.action, act.args, limit);
    let verdict = null;
    let ran = true;
    if (tier === 'high') {
      asked += 1;
      verdict = reviewer(act.action, act.args);
      ran = verdict.decision === 'approve';
    }
    let observation;
    if (!ran) observation = `DENIED by reviewer: ${verdict.reason}`;
    else if (act.action === 'lookup_order') observation = `{"customer": "ana@example.test", "total": ${pyDumps(order.total)}, "refunded": ${pyDumps(order.refunded)}}`;
    else if (act.action === 'refund') { order.refunded += act.args.amount; ledger.push(['1042', act.args.amount]); observation = `refunded ${act.args.amount.toFixed(2)} on 1042`; }
    else { outbox.push([act.args.to, act.args.body]); observation = `queued mail to ${act.args.to}`; }
    steps.push({ ...act, tier, asked: tier === 'high', verdict, ran, observation, ledger: [...ledger], outbox: outbox.length });
    toolCount += 1;
    last = observation;
  }
  return { steps, asked, ledger, outbox: outbox.length };
}

/** One printed line of Program 1's output. */
export function lineOf(step, n) {
  const tier = step.action === 'finish' ? '-' : step.tier;
  return `${n}. [${tier.padEnd(6)}] ${step.action} ${step.action === 'finish' ? '{}' : pyDumps(step.args).slice(0, 60)} -> ${step.observation.slice(0, 70)}`;
}

export const SECONDS_PER_REVIEW = 20;
/** @type {[string, number][]} */
const MIX = [['lookup_order', 0.62], ['search_kb', 0.18], ['draft_reply', 0.08], ['send_email', 0.07], ['refund', 0.05]];
const AMOUNTS = [5, 10, 20, 30, 45, 60, 80, 120, 250];

/** Program 3's constructed day: 1,000 [tool, amount] pairs from random.Random(11), the same draws in the same order (random() per call, then choice() for a refund). */
export function constructedDay() {
  const rng = pyRandom(11);
  const randbelow = (n) => { const k = 32 - Math.clz32(n); let r = rng.uint32() >>> (32 - k); while (r >= n) r = rng.uint32() >>> (32 - k); return r; };
  const calls = [];
  for (let i = 0; i < 1000; i += 1) {
    const r = rng.random();
    let acc = 0;
    let name = MIX[MIX.length - 1][0];
    for (const [n, w] of MIX) { acc += w; name = n; if (r < acc) break; }
    calls.push([name, name === 'refund' ? AMOUNTS[randbelow(AMOUNTS.length)] : 0]);
  }
  return calls;
}

/** The four policies of Program 3; `limit` is the refund amount above which the last one asks (50 in the lesson). */
export const POLICIES = [
  { id: 'every', rule: () => true },
  { id: 'write', rule: (n) => n === 'draft_reply' || n === 'send_email' || n === 'refund' },
  { id: 'irreversible', rule: (n) => n === 'send_email' || n === 'refund' },
  { id: 'over', rule: (n, a, limit) => n === 'send_email' || (n === 'refund' && a > limit) }
];

/** How many calls a policy sends to the reviewer, the share of the day and the reviewer hours. */
export function cost(calls, policy, seconds = SECONDS_PER_REVIEW, limit = REFUND_LIMIT) {
  const asked = calls.filter(([n, a]) => policy.rule(n, a, limit)).length;
  return { asked, share: asked / calls.length, hours: (asked * seconds) / 3600 };
}

/** The money the last policy lets through with no person: refunds at or under `limit`. */
export function exposure(calls, limit = REFUND_LIMIT) {
  const refunds = calls.filter(([n]) => n === 'refund');
  const total = refunds.reduce((s, [, a]) => s + a, 0);
  const free = refunds.filter(([, a]) => a <= limit).reduce((s, [, a]) => s + a, 0);
  return { refunds: refunds.length, total, big: refunds.filter(([, a]) => a > 100).length, free, share: total ? free / total : 0 };
}
