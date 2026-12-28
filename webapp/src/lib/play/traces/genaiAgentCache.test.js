import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, VARIANTS, ledger, noCacheCost } from './genaiAgentCache.js';

// The expected table is what Program 3 of lesson 16 printed.

test('the table of Program 3: tokens sent, tokens read from the cache, hit share and cost of the four variants', () => {
  const printed = {
    stable: [23784, 18945, '79.7%', '0.00794'], stampFirst: [24048, 0, '0.0%', '0.03006'], tools: [23784, 0, '0.0%', '0.02973'], stampLast: [24060, 18954, '78.8%', '0.00828']
  };
  for (const v of VARIANTS) {
    const l = ledger(v);
    assert.deepEqual([l.sent, l.cached, `${(l.share * 100).toFixed(1)}%`, l.cost.toFixed(5)], printed[v], v);
  }
  assert.equal(noCacheCost().toFixed(5), '0.02378');
});

test('twelve calls each, and the first three of the stable prompt are too short to cache: they write everything and read nothing', () => {
  for (const v of VARIANTS) assert.equal(ledger(v).rows.length, 12);
  const stable = ledger('stable');
  assert.deepEqual(stable.rows.slice(0, 3).map((r) => r.cached), [0, 0, 0]);
  assert.equal(stable.rows[3].cached, 1173);
  assert.equal(stable.tooShort, 2, 'calls 2 and 3 share something with the call before them, but under the minimum');
});

test('a timestamp on the first line costs more than having no cache at all (0.03006 against 0.02378), because the writes are never read back', () => {
  assert.ok(ledger('stampFirst').cost > noCacheCost('stampFirst') * 1.2);
  assert.ok(ledger('stampFirst').cost > noCacheCost('stable'));
});

test('everything that changes goes after everything that does not: the stamp last gives hits again and costs 0.00828, a little over the stable 0.00794', () => {
  assert.ok(ledger('stampLast').share > 0.78);
  assert.ok(ledger('stampLast').cost > ledger('stable').cost);
  assert.ok(ledger('stampLast').cost < noCacheCost() / 2);
});

test('the reshuffled tool list shares only the start of the prompt (356 to 397 tokens), under the 1,024 minimum, so the cache never applies', () => {
  const l = ledger('tools');
  assert.equal(Math.max(...l.rows.map((r) => r.shared)), 397);
  assert.equal(l.cached, 0);
});

test('the minimum is a parameter of the stand-in: at 300 tokens the reshuffled list starts to hit; free reads make the stable prompt cheaper again', () => {
  assert.ok(ledger('tools', { ...DEFAULTS, minPrefix: 300 }).cached > 0);
  assert.ok(ledger('stable', { ...DEFAULTS, read: 0 }).cost < ledger('stable').cost);
  assert.equal(ledger('stable', { ...DEFAULTS, minPrefix: 100000 }).cached, 0);
});
