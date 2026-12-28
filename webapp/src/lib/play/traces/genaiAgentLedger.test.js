import test from 'node:test';
import assert from 'node:assert/strict';
import { history, ledger, ledgerProblems, lastN, standInReply, trimByTurns, withoutResult } from './genaiAgentLedger.js';

// The expected text is what Program 3 and the lab of lesson 05 printed (the two-turn history, ledger.py's rule); rows for windows of 8 to 11 and the turn-trim sizes come from running ledger.py here.

test('the history has 11 messages: a system message and two turns of five', () => {
  const h = history();
  assert.equal(h.length, 11);
  assert.deepEqual(h.map((m) => m.role), ['system', 'user', 'assistant', 'tool', 'tool', 'assistant', 'user', 'assistant', 'tool', 'tool', 'assistant']);
  assert.deepEqual(h.filter((m) => m.tool_calls).map((m) => m.tool_calls.map((c) => c.id)), [['call_1a', 'call_1b'], ['call_2a', 'call_2b']]);
});

test('Program 3, case 1: the complete history has no problems', () => {
  assert.deepEqual(ledgerProblems(history()), []);
  assert.equal(standInReply([]), 'accepted');
});

test('Program 3, case 2: the second call left unanswered: the lesson\'s one message, and the stand-in\'s 400', () => {
  const answeredOne = withoutResult(history(), 'call_2b');
  assert.equal(answeredOne.length, 10);
  const { problems, marks } = ledger(answeredOne);
  assert.deepEqual(problems, ["messages[7]: tool call 'call_2b' has no tool message after it"]);
  assert.deepEqual(marks.get(7), { kind: 'unanswered', ids: ['call_2b'] });
  assert.equal(standInReply(problems), "HTTP 400: Invalid parameter 'messages': messages[7]: tool call 'call_2b' has no tool message after it");
});

test('Program 3, case 3: history[-3:] begins with two tool messages and the host check names both orphans, the stand-in only the first', () => {
  const w = lastN(history(), 3);
  assert.deepEqual(w.map((m) => m.role), ['tool', 'tool', 'assistant']);
  const { problems, marks } = ledger(w);
  assert.deepEqual(problems, ["messages[0]: tool message 'call_2a' does not follow an assistant message with that tool call", "messages[1]: tool message 'call_2b' does not follow an assistant message with that tool call"]);
  assert.deepEqual([...marks.keys()], [0, 1]);
  assert.equal(standInReply(problems), "HTTP 400: Invalid parameter 'messages': messages[0]: tool message 'call_2a' does not follow an assistant message with that tool call");
});

test('Program 3, case 4: trim_by_turns(history, 6) keeps 6 of the 11 messages, starts with the user message of turn 2, and passes', () => {
  const fixed = trimByTurns(history(), 6);
  assert.equal(fixed.length, 6);
  assert.deepEqual([fixed[1].role, fixed[1].content], ['user', 'Compare orders B77 and C9001 (turn 2).']);
  assert.deepEqual(ledgerProblems(fixed), []);
});

test('lab step 1: the last n messages for n = 1 to 7 start with assistant, tool, tool, assistant, user, assistant, tool and have 0, 1, 2, 0, 0, 0, 1 problems', () => {
  const printed = [['assistant', 0], ['tool', 1], ['tool', 2], ['assistant', 0], ['user', 0], ['assistant', 0], ['tool', 1]];
  printed.forEach(([role, count], k) => {
    const w = lastN(history(), k + 1);
    assert.deepEqual([w[0].role, ledgerProblems(w).length], [role, count], `last ${k + 1}`);
  });
});

test('windows of 8 to 11 (run with ledger.py): 2 problems, 0, 0, 0; and the turn trim always passes, keeping 6 messages up to a limit of 9 and all 11 from 10', () => {
  assert.deepEqual([8, 9, 10, 11].map((n) => ledgerProblems(lastN(history(), n)).length), [2, 0, 0, 0]);
  for (let n = 1; n <= 11; n += 1) {
    const kept = trimByTurns(history(), n);
    assert.equal(kept.length, n >= 10 ? 11 : 6, `keep ${n}`);
    assert.deepEqual(ledgerProblems(kept), [], `keep ${n}`);
  }
});

test('a tool message after an assistant message that did not make its call is marked stray', () => {
  const h = history();
  const bad = [h[1], h[2], { role: 'tool', tool_call_id: 'call_zzz', content: 'x' }];
  const { problems, marks } = ledger(bad);
  assert.deepEqual(problems, ["messages[1]: tool call 'call_1a' has no tool message after it", "messages[1]: tool call 'call_1b' has no tool message after it", "messages[1]: tool message 'call_zzz' answers a call that this assistant message did not make"]);
  assert.equal(marks.get(2).kind, 'stray');
});
