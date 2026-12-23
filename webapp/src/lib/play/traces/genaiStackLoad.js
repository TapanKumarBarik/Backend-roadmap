// The arithmetic of lesson 11 (the modern GenAI stack), ported from its Python: what one request costs layer by layer, what retries, a fallback provider and a cache do to the
// expected number of calls and to the waiting time, and what a review loop with no cap costs. Every number is an assumption of the lesson's sketch, not a measurement or a price list.

// ---- one request, layer by layer (the lab's Step 1) ----
export const REQUEST = { passages: 4, tokensPerPassage: 250, systemTokens: 400, questionTokens: 50, outTokens: 250, priceIn: 1.0, priceOut: 4.0, ttft: 0.5, secondsPerOutToken: 0.02 };

/** The table of Step 1: a row per layer with its seconds and dollars, the prompt size, the totals and each layer's share of the time. */
export function layerTable(opts = {}) {
  const o = { ...REQUEST, ...opts };
  const inTokens = o.systemTokens + o.questionTokens + o.passages * o.tokensPerPassage;
  const modelSeconds = o.ttft + o.outTokens * o.secondsPerOutToken;
  const modelDollars = (inTokens / 1e6) * o.priceIn + (o.outTokens / 1e6) * o.priceOut;
  const layers = [
    { id: 'gateway', layer: 2, seconds: 0.002, dollars: 0 },
    { id: 'retrieval', layer: 4, seconds: 0.03 + 0.05, dollars: 0 },
    { id: 'prompt', layer: 3, seconds: 0.001, dollars: 0 },
    { id: 'model', layer: 1, seconds: modelSeconds, dollars: modelDollars },
    { id: 'guardrail', layer: 7, seconds: 0.12, dollars: 0 }
  ];
  const totalSeconds = layers.reduce((s, l) => s + l.seconds, 0);
  const totalDollars = layers.reduce((s, l) => s + l.dollars, 0);
  layers.forEach((l) => { l.share = l.seconds / totalSeconds; });
  return { inTokens, layers, totalSeconds, totalDollars, modelShare: modelSeconds / totalSeconds, modelMoneyShare: totalDollars ? modelDollars / totalDollars : 0 };
}

// ---- retries, fallback and cache (Step 2 of the lab, and the "Going deeper" paragraphs) ----
export const POLICY = { p: 0.1, retries: 2, providers: 1, timeout: 3.0, backoff: 0.5, okSeconds: 2.0, hit: 0, callDollars: 0.0032 };

/**
 * A request is tried at provider 1 up to retries + 1 times, then at provider 2 the same way, and so on: providers x (retries + 1) attempts. Each attempt fails with probability p,
 * independently (the lesson's assumption; an outage is not independent: that is p = 1).
 *
 * expectedCalls  the lesson's formula 1 + p + p^2 + ... for a single provider, the same sum over every attempt of the chain when there are more providers
 * worstWait      every attempt runs to its timeout and the backoff doubles after each failed attempt of a provider (the lesson's worst_case function, backoff after the last one too)
 * expectedWait   an attempt that fails takes the full timeout plus its backoff; an attempt that works takes okSeconds. The lesson prints no expected wait: this is the same
 *                model as its worst case, weighted by the chance of getting that far.
 * a cache hit costs no call and no waiting time, so the expected numbers are scaled by (1 - hit); the worst case is the one of a miss.
 */
export function policy(opts = {}) {
  const o = { ...POLICY, ...opts };
  const perProvider = o.retries + 1;
  const attempts = o.providers * perProvider;
  let calls = 0;
  let wait = 0;
  let worst = 0;
  for (let j = 0; j < attempts; j += 1) {
    const reach = o.p ** j; // 0 ** 0 is 1 in JavaScript, as it should be
    const failTime = o.timeout + o.backoff * 2 ** (j % perProvider);
    calls += reach;
    wait += reach * ((1 - o.p) * Math.min(o.okSeconds, o.timeout) + o.p * failTime);
    worst += failTime;
  }
  const miss = 1 - o.hit;
  return {
    attempts,
    expectedCalls: calls,
    expectedCallsWithCache: calls * miss,
    allFail: o.p ** attempts,
    expectedWait: wait,
    expectedWaitWithCache: wait * miss,
    worstWait: worst,
    dollarsPerRequest: calls * miss * o.callDollars,
    dollarsPer1000: calls * miss * o.callDollars * 1000
  };
}

/** The lesson's five designs for the worst-case table: providers and retries. */
export const DESIGNS = [[1, 0], [1, 1], [2, 1], [2, 2], [3, 2]];

// ---- a review loop with no cap (Section 3) ----
export const LOOP = { roles: 3, inTokens: 2000, outTokens: 300, priceIn: 1.0, priceOut: 4.0, secondsPerCall: 2.0, queriesPerDay: 1000 };

/** What `calls` model calls one after another cost in the sketch: dollars, waiting seconds and dollars a day. */
export function callsCost(calls, opts = {}) {
  const o = { ...LOOP, ...opts };
  const perCall = (o.inTokens / 1e6) * o.priceIn + (o.outTokens / 1e6) * o.priceOut;
  const dollars = calls * perCall;
  return { perCall, calls, dollars, seconds: calls * o.secondsPerCall, perDay: dollars * o.queriesPerDay };
}

/** What `rounds` rounds of the three reviewing roles cost: one call per role per round. */
export function loop(rounds, opts = {}) {
  const o = { ...LOOP, ...opts };
  return { ...callsCost(o.roles * rounds, o), timesThreeRounds: (o.roles * rounds) / (o.roles * 3) };
}

/** The first four designs of the lesson's table, by the number of calls each makes. */
export const FIXED_DESIGNS = [['onePrompt', 1], ['retrieval', 1], ['toolRound', 2], ['workflow', 3]];
