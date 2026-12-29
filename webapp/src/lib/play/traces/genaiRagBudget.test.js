import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNKS, DEFAULT_BUDGET, FIXED_TOKENS, PROGRAM2, WRAPPER, hasDraft, pack, program2Totals } from './genaiRagBudget.js';

// The expected values are what lesson 10's Program 1 and Program 2 printed and what its worked example says (copied from the lesson text).

test('Program 1: the ten chunks, their token counts and the constants', () => {
  assert.deepEqual(CHUNKS.map((c) => c.tokens), [32, 37, 40, 23, 32, 11, 16, 11, 20, 35]);
  assert.deepEqual(CHUNKS.map((c) => c.id).slice(0, 6), ['plans.md:4', 'plans.md:3', 'changelog.md:2', 'plans.md:1', 'plans.md:2', 'billing_v1_DRAFT.md:1']);
  assert.deepEqual([WRAPPER, DEFAULT_BUDGET, FIXED_TOKENS], [4, 140, 66]);
  assert.equal(CHUNKS.filter((c) => c.draft).length, 1);
});

test('Program 1: stop at the first chunk that does not fit gives 3 chunks and 121 tokens', () => {
  const r = pack(140, 'stop');
  assert.deepEqual(r.picked, ['plans.md:4', 'plans.md:3', 'changelog.md:2']);
  assert.equal(r.used, 121);
  const four = r.steps[3];
  assert.equal(four.decision, 'stop');
  assert.equal(four.cost, 27);
  assert.equal(four.usedAfter + four.cost, 148, 'the Starter plan would make it 148 in all');
  assert.deepEqual(r.steps.slice(4).map((s) => s.decision), Array(6).fill('unread'));
  assert.equal(hasDraft(r), false);
});

test('Program 1: skip it and keep filling gives 4 chunks and 136 tokens, and the fourth is the draft', () => {
  const r = pack(140, 'skip');
  assert.deepEqual(r.picked, ['plans.md:4', 'plans.md:3', 'changelog.md:2', 'billing_v1_DRAFT.md:1']);
  assert.equal(r.used, 136);
  assert.deepEqual(r.steps.slice(0, 6).map((s) => s.decision), ['keep', 'keep', 'keep', 'skip', 'skip', 'keep']);
  assert.equal(r.steps[5].left, 19);
  assert.equal(r.steps[5].cost, 15);
  assert.equal(hasDraft(r), true);
});

test('the worked example: the status filter drops the draft before packing, so the 19 tokens go to the next short chunk instead', () => {
  const r = pack(140, 'skip', true);
  assert.equal(r.steps[5].decision, 'drop');
  assert.equal(hasDraft(r), false);
  assert.deepEqual(r.steps.slice(6).map((s) => s.decision), ['skip', 'keep', 'skip', 'skip']);
  assert.deepEqual(r.picked, ['plans.md:4', 'plans.md:3', 'changelog.md:2', 'refunds.md:3']);
  assert.equal(r.used, 136);
});

test('a larger budget takes the Starter plan and the Pro plan; a tiny one takes nothing', () => {
  const big = pack(400, 'stop');
  assert.equal(big.picked.length, 10);
  assert.equal(big.used, CHUNKS.reduce((a, c) => a + c.tokens + WRAPPER, 0));
  assert.equal(big.used, 297, 'the 257 tokens of the ten chunks and 40 of wrappers');
  assert.equal(pack(10, 'stop').picked.length, 0);
  assert.equal(pack(10, 'skip').picked.length, 0);
  assert.equal(pack(15, 'skip').picked[0], 'billing_v1_DRAFT.md:1');
});

test('the budget is never exceeded, whatever the budget and the policy', () => {
  for (let budget = 0; budget <= 320; budget += 1) {
    for (const policy of ['stop', 'skip']) for (const drop of [false, true]) {
      const r = pack(budget, policy, drop);
      assert.ok(r.used <= budget, `${budget} ${policy} ${drop}`);
      assert.equal(r.used, r.steps.filter((s) => s.decision === 'keep').reduce((a, s) => a + s.cost, 0));
    }
  }
});

test('Program 2, recorded: five kept chunks of 28, 51, 28, 19 and 32 tokens, three dropped, and 2 tokens left when the next needed 24', () => {
  const t = program2Totals();
  assert.deepEqual(PROGRAM2.log.filter((r) => r.decision === 'keep').map((r) => r.cost), [28, 51, 28, 19, 32]);
  assert.equal(t.kept, 5);
  assert.equal(t.dropped, 3);
  assert.equal(t.used, 158);
  assert.equal(t.left, 2);
  assert.equal(PROGRAM2.log.at(-1).decision, 'stop');
  assert.equal(PROGRAM2.log.at(-1).cost, 24);
  assert.equal(PROGRAM2.promptTokens, 237);
});
