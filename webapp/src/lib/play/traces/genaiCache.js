// The arithmetic of lesson 12 of track 01 (token cost economics): what a request costs with no cache, with a cache write and with a cache read, after how many requests a write
// pays back, what a slow stream does to a cache with a lifetime, and what ten parallel requests cost. Units are "input-token equivalents": one normal input token is 1.0 and every
// other kind of token is a multiple of it. The multipliers are assumed values, never a provider's prices, and the lesson shows no price list: neither does this file.

/** The lesson's request: a fixed 14,000-token prefix, 250 tokens that change per request, 400 output tokens; output 5x, cache read 0.1x, no batch discount. */
export const DEFAULTS = { fixed: 14000, variable: 250, out: 400, outX: 5, read: 0.1, batch: 1 };

/** The two cache lifetimes the lesson prices: the minutes an entry lives and the multiplier of the write. */
export const LIFETIMES = { '5-minute': { minutes: 5, write: 1.25 }, '1-hour': { minutes: 60, write: 2 } };

/** Avoids 1400.0000000000002 showing up in the last digits. */
const clean = (x) => Math.round(x * 1e6) / 1e6;

/**
 * Units for one request. `kind` is 'none' (no cache: the prefix at the normal input price), 'write' (the prefix is stored, at the write multiplier) or 'read' (the prefix is
 * found, at the read multiplier). `p.batch` is the multiplier of a batch API (0.5 for "50% off"), applied to the whole request.
 */
export function requestUnits(p, kind, write) {
  const prefix = kind === 'read' ? p.fixed * p.read : kind === 'write' ? p.fixed * write : p.fixed;
  return clean((p.variable + prefix + p.out * p.outX) * p.batch);
}

/** Total units of n requests that all fall inside the lifetime: one write, then n-1 reads. */
export function cachedTotal(p, n, write) {
  return clean(requestUnits(p, 'write', write) + (n - 1) * requestUnits(p, 'read', write));
}

/** After how many requests the cache is strictly cheaper than none (a tie is not a saving); null if it never is within `limit` requests. */
export function breakEven(p, write, limit = 99) {
  for (let n = 1; n <= limit; n += 1) if (cachedTotal(p, n, write) < clean(n * requestUnits(p, 'none', write))) return n;
  return null;
}

/** The lesson's three one-request costs: no caching, warm cache (a read), and a prefix that changes on every call (a write that is never read). */
export function oneRequest(p, write) {
  const none = requestUnits(p, 'none', write);
  const warm = requestUnits(p, 'read', write);
  const busted = requestUnits(p, 'write', write);
  return { none, warm, busted, noneVsWarm: none / warm, bustedVsWarm: busted / warm, bustedVsNone: busted / none };
}

/**
 * `requests` requests for one prefix, one every `gap` minutes. A request is a hit if the last request that used the prefix started less than `ttl` minutes ago (every use
 * refreshes it, measured from the start of the request). `busted` means the prefix differs on every request, so no request can hit.
 */
export function stream(p, { gap, requests, ttl, write, busted = false }) {
  let last = null;
  let total = 0;
  const hits = [];
  for (let i = 0; i < requests; i += 1) {
    const now = i * gap;
    const hit = !busted && last !== null && now - last < ttl;
    total += requestUnits(p, hit ? 'read' : 'write', write);
    hits.push(hit);
    last = now;
  }
  const none = requests * requestUnits(p, 'none', write);
  return { hits, total: clean(total), hitCount: hits.filter(Boolean).length, none: clean(none), vsNone: total / none };
}

/** `count` identical requests sent together (each writes its own entry) against one request first and the rest after its response starts. */
export function burst(p, count, write) {
  const parallel = clean(count * requestUnits(p, 'write', write));
  const staggered = clean(requestUnits(p, 'write', write) + (count - 1) * requestUnits(p, 'read', write));
  return { parallel, staggered, ratio: staggered / parallel };
}
