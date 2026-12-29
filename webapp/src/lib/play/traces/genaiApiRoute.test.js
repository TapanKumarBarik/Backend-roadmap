import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, CATALOG, judge, route } from './genaiApiRoute.js';

// Expected values are what Section 3 of lesson 17 printed (and what running its program here printed): the model chosen and the "n of 4 models eligible" text for each of six requests.
const PRINTED = [
  ['short classification', 'local-small', '4 of 4 models eligible'],
  ['long document summary', 'hosted-small', '3 of 4 models eligible'],
  ['tool-using agent step', 'hosted-medium', '2 of 4 models eligible'],
  ['hard reasoning task', 'hosted-large', '1 of 4 models eligible'],
  ['private note, short', 'local-small', '1 of 4 models eligible'],
  ['private note, long', null, 'no model satisfies the constraints']
];

test('the six requests of the lesson choose what the lesson printed', () => {
  assert.equal(CASES.length, 6);
  CASES.forEach((c, i) => {
    const r = route(c);
    assert.equal(c.name, PRINTED[i][0]);
    assert.equal(r.chosen, PRINTED[i][1], c.name);
    assert.equal(r.why, PRINTED[i][2], c.name);
  });
});

test('the catalogue is the lesson\'s four models', () => {
  assert.deepEqual(CATALOG.map((m) => [m.name, m.context, m.tools, m.priceIn, m.priceOut, m.tier, m.local]), [
    ['local-small', 8000, false, 0, 0, 1, true], ['hosted-small', 128000, true, 0.1, 0.4, 1, false],
    ['hosted-medium', 200000, true, 1, 4, 2, false], ['hosted-large', 200000, true, 5, 25, 3, false]
  ]);
});

test('the 60,000-token summary removes the local model for its context, and why each model drops out is named', () => {
  const rows = route(CASES[1]).rows;
  assert.deepEqual(rows[0].reasons, [{ rule: 'context', have: 8000, need: 60800 }]);
  assert.deepEqual(rows.slice(1).map((x) => x.reasons.length), [0, 0, 0]);
});

test('the tool-using step removes two models for different reasons and keeps the cheaper of the rest', () => {
  const rows = route(CASES[2]).rows;
  assert.deepEqual(rows[0].reasons.map((x) => x.rule), ['tools', 'tier']);
  assert.deepEqual(rows[1].reasons.map((x) => x.rule), ['tier']);
  assert.equal(rows[2].eligible && rows[3].eligible, true);
  assert.ok(rows[2].cost < rows[3].cost);
});

test('the long private note: only the local model is allowed and it cannot hold the note, so the router refuses and does not fall back to the cheapest hosted model', () => {
  const r = route(CASES[5]);
  assert.equal(r.chosen, null);
  assert.equal(r.eligible, 0);
  assert.deepEqual(r.rows.map((x) => x.reasons.map((y) => y.rule)), [['context'], ['private'], ['private'], ['private']]);
  const cheapestHosted = r.rows.slice(1).sort((a, b) => a.cost - b.cost)[0];
  assert.equal(cheapestHosted.model.name, 'hosted-small', 'it would have been the cheapest model, which is why privacy is a filter and not a cost term');
});

test('costs are tokens x price per million: the 60,000-token summary costs $0.006320 on hosted-small and $0.0632 on hosted-medium', () => {
  const rows = route(CASES[1]).rows;
  assert.equal(rows[1].cost.toFixed(6), '0.006320');
  assert.equal(rows[2].cost.toFixed(4), '0.0632');
  assert.equal(judge(CATALOG[0], CASES[0]).cost, 0);
});

test('a tie on cost goes to the first model of the catalogue, as the lesson\'s min() does', () => {
  const r = route({ tokensIn: 0, tokensOut: 0, needsTools: false, minTier: 1, isPrivate: false });
  assert.equal(r.chosen, 'local-small');
});
