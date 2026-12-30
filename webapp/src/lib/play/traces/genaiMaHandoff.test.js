import test from 'node:test';
import assert from 'node:assert/strict';
import { ANSWER, DEFAULT_CONVERSATION, LESSON_CONVERSATIONS, MAX_TURNS, USER, cleanConversation, compare, supervisor, swarm } from './genaiMaHandoff.js';

// The expected values are what lesson 05's Program 1 printed (copied from the lesson text), and the worked example's own sums.

test('the lesson\'s six conversations: switches, swarm calls and context, supervisor calls and context', () => {
  const printed = [
    ['AAAAAAAAAAAA', 0, 12, 21000, 36, 1200],
    ['AAAAAABBBBBB', 1, 13, 21000, 36, 1200],
    ['AAAABBBBCCCC', 2, 14, 21000, 36, 1200],
    ['AABBAABBAABB', 5, 17, 21000, 36, 1200],
    ['ABCABCABCABC', 11, 23, 21000, 36, 1200],
    ['ABABABABABAB', 11, 23, 21000, 36, 1200]
  ];
  assert.deepEqual(LESSON_CONVERSATIONS, printed.map((r) => r[0]));
  assert.deepEqual([USER, ANSWER], [100, 200]);
  for (const [conv, switches, swarmCalls, swarmCtx, supCalls, supCtx] of printed) {
    const r = compare(conv);
    assert.equal(r.turns, 12);
    assert.deepEqual([r.switches, r.swarm.calls, r.swarm.ctx, r.supervisor.calls, r.supervisor.ctx], [switches, swarmCalls, swarmCtx, supCalls, supCtx], conv);
  }
});

test('the worked example: AABBAABBAABB switches at turns 3, 5, 7, 9 and 11, so 12 + 5 = 17 calls; the history before turn k is 300 x (k - 1)', () => {
  assert.equal(DEFAULT_CONVERSATION, 'AABBAABBAABB');
  const s = swarm(DEFAULT_CONVERSATION);
  assert.deepEqual(s.turns.filter((t) => t.handed).map((t) => t.turn), [3, 5, 7, 9, 11]);
  assert.equal(s.calls, 17);
  s.turns.forEach((t, i) => assert.equal(t.reads, 100 + 300 * i, `turn ${t.turn}`));
  assert.equal(s.ctx, 21000, '100 + 400 + 700 + ... = 19,800 + 1,200');
  const v = supervisor(DEFAULT_CONVERSATION);
  assert.equal(v.calls, 36);
  assert.equal(v.ctx, 1200);
  assert.equal(s.calls * 2 < v.calls, true, 'less than half the calls');
  assert.equal((s.ctx / v.ctx).toFixed(1), '17.5', 'about 17 times more tokens read');
});

test('ABCABCABCABC switches on 11 of 12 turns: 23 calls against 36', () => {
  const r = compare('ABCABCABCABC');
  assert.equal(r.switches, 11);
  assert.equal(r.swarm.calls, 23);
});

test('the swarm\'s context total does not depend on the topic pattern, only on the token sizes; the supervisor\'s does not depend on the answers', () => {
  const a = compare('AAAAAAAAAAAA', 100, 200).swarm.ctx;
  assert.equal(compare('ABCABCABCABC', 100, 200).swarm.ctx, a);
  assert.notEqual(compare('AAAAAAAAAAAA', 100, 300).swarm.ctx, a);
  assert.equal(compare('AAAAAAAAAAAA', 100, 300).supervisor.ctx, 1200);
});

test('what the reader types is cleaned to the letters A, B and C and at most 24 turns, and an empty conversation costs nothing', () => {
  assert.equal(cleanConversation('abc xyz-aab'), 'ABCAAB');
  assert.equal(cleanConversation('A'.repeat(40)).length, MAX_TURNS);
  const e = compare('');
  assert.deepEqual([e.swarm.calls, e.swarm.ctx, e.supervisor.calls, e.ratio], [0, 0, 0, null]);
});
