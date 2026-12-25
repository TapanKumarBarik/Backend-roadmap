// Lesson 13 of the GPU track (cloud GPU economics): Program A's cost model (dollars per million generated tokens by card, batch size, efficiency and utilisation), the constructed day
// of traffic of section 2 (always on against started on demand), and Program D's break-even against a per-token API. Prices and bandwidths are the ones the lesson read from the vendor
// pages on 2026-12-24; throughput is the lesson's upper bound (every weight byte and every sequence's KV cache read once per step), times an efficiency you choose.

export const W_GB = 16.06; // Llama 3 8B in bf16
export const KV_GB = 0.268; // KV cache of one 2,048-token sequence
export const OVERHEAD = 0.1;
export const RESERVE = 1.0;
/** name: [price in $ per hour, memory in GB, bandwidth in GB/s] */
export const CARDS = {
  'RTX 4090': [0.89, 24, 1008],
  'RTX 5090': [1.39, 32, 1792],
  'RTX PRO 6000': [2.69, 96, 1792],
  L40S: [1.09, 48, 864],
  'A100 PCIe': [2.09, 80, 1935],
  'A100 SXM': [2.19, 80, 2039],
  'H100 NVL': [3.19, 94, 3900],
  'H100 SXM': [4.39, 80, 3350],
  H200: [5.29, 141, 4800]
};
export const DEFAULT_CARD = 'RTX 5090';
export const API = { standard: 0.5, batch: 0.25 };
export const HOURS_PER_MONTH = 730;
/** The constructed demand of section 2: thousands of tokens asked for in each hour of one day. */
export const DEMAND_K = [0, 0, 0, 0, 0, 0, 40, 300, 900, 1500, 2200, 2800, 3400, 3000, 2600, 2000, 1500, 900, 400, 200, 80, 0, 0, 0];
const COLD_SECONDS_PER_GB = 2.5; // this laptop's disk, not a cloud disk

export const tokensPerSecond = (bw, n, e) => (e * n) / ((W_GB + n * KV_GB) / bw);
export const fits = (mem, n) => (W_GB + n * KV_GB) * (1 + OVERHEAD) <= mem - RESERVE;
export const usdPerMillion = (price, tps) => (price / (tps * 3600)) * 1e6;
/** The most sequences of 2,048 tokens that fit the card by the lesson's rule (0 if the weights alone do not fit). */
export function maxBatch(mem) {
  let n = 0;
  while (fits(mem, n + 1) && n < 4096) n += 1;
  return n;
}

/** The chain of the bill for one card: price per hour, tokens per second, utilisation, dollars per useful million tokens. `fit` is false when the batch does not fit the card. `tpsOverride` is for the lesson's own day and sensitivity programs, which take 1,164 tokens a second as a whole number. */
export function chain(card, n, e, utilisation = 1, tpsOverride = null) {
  const [price, mem, bw] = CARDS[card];
  const fit = fits(mem, n);
  const tps = fit ? (tpsOverride ?? tokensPerSecond(bw, n, e)) : 0;
  const atFull = fit ? usdPerMillion(price, tps) : null;
  const useful = tps * utilisation;
  return { card, price, mem, bw, n, e, utilisation, fit, tps, usefulTps: useful, atFull, perMillion: fit && utilisation > 0 ? atFull / utilisation : null, millionPerHour: (useful * 3600) / 1e6 };
}

/** Section 2's day on one card: always on, or started on demand and billed per second (the load of the weights billed at each wake-up). Null if the busiest hour needs more than one card. */
export function day(card, n, e) {
  const c = chain(card, n, e);
  if (!c.fit) return null;
  const capK = (c.tps * 3600) / 1000;
  const total = DEMAND_K.reduce((a, b) => a + b, 0);
  const peak = Math.max(...DEMAND_K);
  if (peak > capK) return { enough: false, capK, total, peak };
  const coldSeconds = W_GB * COLD_SECONDS_PER_GB;
  const alwaysOn = 24 * c.price;
  const busySeconds = DEMAND_K.reduce((s, d) => s + (d / capK) * 3600, 0);
  const wakes = DEMAND_K.filter((d, i) => d > 0 && (i === 0 || DEMAND_K[i - 1] === 0)).length;
  const onDemand = ((busySeconds + wakes * coldSeconds) * c.price) / 3600;
  return {
    enough: true, capK, total, peak, coldSeconds, wakes, alwaysOn, onDemand,
    utilisation: total / (24 * capK), alwaysOnPerMillion: (alwaysOn / total) * 1000, onDemandPerMillion: (onDemand / total) * 1000
  };
}

/** Program D: the always-on rental for a month against an API price per million output tokens. `share` is the break-even as a share of the card's capacity at 100% busy. */
export function againstApi(card, n, e, apiPrice) {
  const c = chain(card, n, e);
  if (!c.fit) return null;
  const monthly = c.price * HOURS_PER_MONTH;
  const capacityMtok = (c.tps * 3600 * HOURS_PER_MONTH) / 1e6;
  const breakEvenMtok = monthly / apiPrice;
  return { monthly, capacityMtok, breakEvenMtok, share: breakEvenMtok / capacityMtok, averageTps: (breakEvenMtok * 1e6) / (HOURS_PER_MONTH * 3600) };
}
