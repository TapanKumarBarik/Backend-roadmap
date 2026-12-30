import test from 'node:test';
import assert from 'node:assert/strict';
import { LAB1, PROGRAM1, PROGRAM2, START, THINK_TOKENS, interleave, lostChanges, program2Facts, wasted } from './genaiMaBoard.js';
import { pyFixed } from './genaiPromptFormat.js';

// Expected values: the worked example of lesson 08 ("one lost flag") and what Program 1, Program 2 and Lab step 1 printed (copied from the lesson text).

test('the blind rule loses one of the two changes, and which one depends on who writes last', () => {
  const a = interleave('blind', 'fraud');
  assert.deepEqual(a.final, { fraud_flag: false, refund_status: 'approved', version: 2 });
  assert.deepEqual(a.lost, ['fraud_flag']);
  const b = interleave('blind', 'billing');
  assert.deepEqual(b.final, { fraud_flag: true, refund_status: 'pending', version: 2 });
  assert.deepEqual(b.lost, ['refund_status']);
});

test('the board after the first write holds that one change; the second write puts the old copy back over it', () => {
  const r = interleave('blind', 'fraud');
  assert.deepEqual(r.steps.map((s) => s.event), ['start', 'read', 'write', 'write']);
  assert.deepEqual(r.steps[2].board, { fraud_flag: true, refund_status: 'pending', version: 1 });
  assert.deepEqual(r.steps[1].held.billing, { fraud_flag: false, refund_status: 'approved', version: 0 });
});

test('field-level writes keep both changes in either order, with no refusal', () => {
  for (const first of ['fraud', 'billing']) {
    const r = interleave('fields', first);
    assert.deepEqual(r.final, { fraud_flag: true, refund_status: 'approved', version: 2 });
    assert.deepEqual(r.lost, []);
    assert.equal(r.steps.some((s) => s.event === 'refused'), false);
  }
});

test('the compare-and-swap refuses the stale write, the writer re-reads and re-applies its field, and both changes are kept', () => {
  for (const first of ['fraud', 'billing']) {
    const r = interleave('cas', first);
    assert.deepEqual(r.steps.map((s) => s.event), ['start', 'read', 'write', 'refused', 'reread', 'write']);
    assert.equal(r.steps[3].staleVersion, 0);
    assert.equal(r.steps[3].board.version, 1, 'a refused write changes nothing');
    assert.deepEqual(r.final, { fraud_flag: true, refund_status: 'approved', version: 2 });
    assert.deepEqual(r.lost, []);
  }
});

test('lostChanges names what is missing', () => {
  assert.deepEqual(lostChanges(START), ['fraud_flag', 'refund_status']);
  assert.deepEqual(lostChanges({ fraud_flag: true, refund_status: 'approved', version: 9 }), []);
});

test('Program 1: 231 and 169 lost of 400 for the blind rule (they add to 400), none for fields and cas', () => {
  assert.equal(PROGRAM1.trials, 400);
  const blind = PROGRAM1.rows[0];
  assert.deepEqual([blind.fraudLost, blind.refundLost, blind.both], [231, 169, 0]);
  assert.equal(blind.fraudLost + blind.refundLost, 400);
  for (const r of PROGRAM1.rows.slice(1)) assert.deepEqual([r.fraudLost, r.refundLost, r.both], [0, 0, 400]);
  assert.deepEqual(PROGRAM1.earlier, { fraudLost: 220, refundLost: 178, both: 2 });
});

test('Program 2: the blind board ends at 250 for every K; the cas board is exact and costs 1.68, 2.48 and 2.90 attempts per commit', () => {
  const blind = PROGRAM2.rows.filter((r) => r.mode === 'blind');
  assert.deepEqual(blind.map((r) => r.final), [250, 250, 250, 250]);
  assert.deepEqual(blind.map((r) => program2Facts(r).lost), [0, 25, 75, 175]);
  assert.deepEqual(blind.map((r) => program2Facts(r).expected), [250, 500, 1000, 2000]);
  const cas = PROGRAM2.rows.filter((r) => r.mode === 'cas');
  assert.deepEqual(cas.map((r) => program2Facts(r).lost), [0, 0, 0, 0]);
  assert.deepEqual(cas.map((r) => pyFixed(program2Facts(r).perCommit, 2)), ['1.00', '1.68', '2.48', '2.90']);
  assert.equal(cas[3].attempts, 581);
  assert.equal(cas[3].conflicts, 381);
  assert.equal(cas[3].attempts - 8 * 25, cas[3].conflicts - 0, 'attempts minus commits are the conflicts');
  for (const r of PROGRAM2.rows) assert.equal(r.attempts - r.K * 25, r.conflicts);
});

test('Lab step 1: at 800 tokens a step, the shared row wasted 24,000 and 328,800 tokens and the row per agent none', () => {
  assert.equal(THINK_TOKENS, 800);
  const by = (design, K) => LAB1.rows.find((r) => r.design === design && r.K === K);
  assert.deepEqual(wasted(by('cas', 2)), { steps: 30, tokens: 24000, needed: 50 });
  assert.deepEqual(wasted(by('cas', 8)), { steps: 411, tokens: 328800, needed: 200 });
  assert.deepEqual(wasted(by('own', 2)), { steps: 0, tokens: 0, needed: 50 });
  assert.deepEqual(wasted(by('own', 8)), { steps: 0, tokens: 0, needed: 200 });
  assert.equal(wasted(by('cas', 8), 1000).tokens, 411000);
});
