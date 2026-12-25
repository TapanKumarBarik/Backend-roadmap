import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, DEFAULT_CARD, API, againstApi, chain, day, fits, maxBatch } from './genaiCloudCost.js';

// The expected numbers are what the programs of lesson 13 printed: Program A (cost_model.py, both efficiencies), section 2 (utilization.py) and Program D (api_vs_rent.py).

const cell = (card, n, e) => { const c = chain(card, n, e); return c.fit ? `${c.atFull.toFixed(2)} ${c.tps.toFixed(0)}` : 'does not fit'; };

test('Program A, e = 1.0: dollars per million tokens and tokens per second at 1 and 32 sequences, nine cards', () => {
  const printed = {
    'RTX 4090': ['4.00 62', 'does not fit'], 'RTX 5090': ['3.52 110', '0.17 2328'], 'RTX PRO 6000': ['6.81 110', '0.32 2328'], L40S: ['5.72 53', '0.27 1122'],
    'A100 PCIe': ['4.90 119', '0.23 2513'], 'A100 SXM': ['4.87 125', '0.23 2648'], 'H100 NVL': ['3.71 239', '0.17 5066'], 'H100 SXM': ['5.94 205', '0.28 4351'], H200: ['5.00 294', '0.24 6235']
  };
  for (const [card, [one, many]] of Object.entries(printed)) assert.deepEqual([cell(card, 1, 1), cell(card, 32, 1)], [one, many], card);
});

test('Program A, e = 0.5: every cost doubles and the tokens per second halve', () => {
  const printed = {
    'RTX 4090': ['8.01 31', 'does not fit'], 'RTX 5090': ['7.04 55', '0.33 1164'], 'RTX PRO 6000': ['13.62 55', '0.64 1164'], L40S: ['11.44 26', '0.54 561'],
    'A100 PCIe': ['9.80 59', '0.46 1257'], 'A100 SXM': ['9.74 62', '0.46 1324'], 'H100 NVL': ['7.42 119', '0.35 2533'], 'H100 SXM': ['11.89 103', '0.56 2176'], H200: ['10.00 147', '0.47 3117']
  };
  for (const [card, [one, many]] of Object.entries(printed)) assert.deepEqual([cell(card, 1, 0.5), cell(card, 32, 0.5)], [one, many], card);
});

test('the RTX 4090 cannot hold 32 sequences (a fit failure no price fixes); it holds fewer, and the other cards hold 32', () => {
  assert.equal(fits(24, 32), false);
  assert.ok(maxBatch(24) >= 1 && maxBatch(24) < 32);
  for (const card of Object.keys(CARDS).filter((c) => c !== 'RTX 4090')) assert.ok(maxBatch(CARDS[card][1]) >= 32, card);
});

test('sensitivity of an always-on RTX 5090 at 32 sequences and e = 0.5: 100% 0.33, 50% 0.66, 25% 1.33, 10% 3.32, 5% 6.63 dollars per million tokens', () => {
  const printed = { 1: '0.33', 0.5: '0.66', 0.25: '1.33', 0.1: '3.32', 0.05: '6.63' };
  for (const [u, want] of Object.entries(printed)) assert.equal(chain(DEFAULT_CARD, 32, 0.5, Number(u), 1164).perMillion.toFixed(2), want, `utilisation ${u}`); // utilization.py takes 1,164 tok/s as a whole number
  assert.equal(chain(DEFAULT_CARD, 32, 0.5, 0.05).perMillion.toFixed(2), '6.64'); // from the unrounded 1,163.8: one cent more at 5%
  // 1 / utilisation: 5% costs 20 times as much as 100%
  assert.ok(Math.abs(chain(DEFAULT_CARD, 32, 0.5, 0.05).perMillion / chain(DEFAULT_CARD, 32, 0.5, 1).perMillion - 20) < 1e-9);
});

test('batching alone: at e = 1 the cost per million tokens falls about 21 times from 1 to 32 sequences on the RTX 5090, and the nine cards differ by under 2 times at one sequence only on the price-per-bandwidth ratio', () => {
  const one = chain('RTX 5090', 1, 1).atFull;
  const many = chain('RTX 5090', 32, 1).atFull;
  assert.equal((one / many).toFixed(1), '21.2');
  const ones = Object.keys(CARDS).map((c) => chain(c, 1, 1).atFull);
  assert.equal(Math.min(...ones).toFixed(2), '3.52');
  assert.equal(Math.max(...ones).toFixed(2), '6.81');
});

test('section 2: capacity 4,190k tokens an hour, demand 21,820k, peak 3,400k (81%); always on $33.36 a day, 21.7% busy, $1.53 per million; on demand $7.25, 1 wake-up of 40 s, $0.33 per million', () => {
  const d = day(DEFAULT_CARD, 32, 0.5);
  assert.equal(d.enough, true);
  assert.deepEqual([d.capK.toFixed(0), d.total, d.peak, ((d.peak / d.capK) * 100).toFixed(0)], ['4190', 21820, 3400, '81']);
  assert.deepEqual([d.alwaysOn.toFixed(2), (d.utilisation * 100).toFixed(1), d.alwaysOnPerMillion.toFixed(2)], ['33.36', '21.7', '1.53']);
  assert.deepEqual([d.onDemand.toFixed(2), d.wakes, d.coldSeconds.toFixed(0), d.onDemandPerMillion.toFixed(2)], ['7.25', 1, '40', '0.33']);
  // the day's own utilisation in the formula gives the same always-on cost
  assert.equal(chain(DEFAULT_CARD, 32, 0.5, d.utilisation).perMillion.toFixed(4), d.alwaysOnPerMillion.toFixed(4));
  assert.equal((d.alwaysOnPerMillion / d.onDemandPerMillion).toFixed(1), '4.6');
});

test('a card too slow for the busiest hour is said so, and a batch that does not fit gives no day', () => {
  assert.equal(day('RTX 4090', 32, 0.5), null);
  assert.equal(day('L40S', 32, 0.5).enough, false); // 561 tokens a second is 2,020k an hour, under the 3,400k peak
  assert.equal(day('H200', 32, 0.5).enough, true);
});

test('Program D: the RTX 5090 rental is $1,014.70 a month, 3,059 million tokens at 100% busy; the API at $0.50 breaks even at 2,029 MTok = 66% (772 tok/s), the batch API at $0.25 at 4,059 = 133% (1,544 tok/s)', () => {
  const std = againstApi(DEFAULT_CARD, 32, 0.5, API.standard);
  const batch = againstApi(DEFAULT_CARD, 32, 0.5, API.batch);
  assert.equal(std.monthly.toFixed(2), '1014.70');
  assert.equal(std.capacityMtok.toFixed(0), '3059');
  assert.deepEqual([std.breakEvenMtok.toFixed(0), (std.share * 100).toFixed(0), std.averageTps.toFixed(0)], ['2029', '66', '772']);
  assert.deepEqual([batch.breakEvenMtok.toFixed(0), (batch.share * 100).toFixed(0), batch.averageTps.toFixed(0)], ['4059', '133', '1544']);
  // the break-even share is the cost at full load divided by the API price
  assert.ok(Math.abs(std.share - chain(DEFAULT_CARD, 32, 0.5).atFull / API.standard) < 1e-9);
});

test('zero utilisation has no cost per token, and a batch that does not fit has no chain', () => {
  assert.equal(chain(DEFAULT_CARD, 32, 0.5, 0).perMillion, null);
  const c = chain('RTX 4090', 32, 0.5);
  assert.deepEqual([c.fit, c.atFull, c.perMillion], [false, null, null]);
  assert.equal(againstApi('RTX 4090', 32, 0.5, 0.5), null);
});
