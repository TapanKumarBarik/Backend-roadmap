import test from 'node:test';
import assert from 'node:assert/strict';
import { PRINTED, history, label, naiveKept, orphans, pick, row, standIn, startsWith, trimKept } from './genaiLcTrim.js';

// Expected values are the rows lesson 02 printed for Program 5 (trim.py); the other budgets were run with the lesson's own program on langchain-core 1.9.7 (the two tables below).

const h = history();

test('the history is the nine labels the lesson printed', () => {
  assert.deepEqual(h.map(label), ['System', 'Human', 'AI[c1]', 'Tool[c1]', 'AI', 'Human', 'AI[c2]', 'Tool[c2]', 'AI']);
  assert.deepEqual(orphans(h), []);
});

test('naive -2 and naive -3 are the lesson\'s rows: Tool[c2] without its call, then valid by luck', () => {
  for (const k of [2, 3]) {
    const { labels, orphans: bad } = row(h, naiveKept(h, k));
    assert.deepEqual([labels, bad], PRINTED.naive[k], `naive -${k}`);
  }
});

test('trim 4, 5 and 6 are the lesson\'s rows: the system message alone, then the last turn twice', () => {
  for (const n of [4, 5, 6]) {
    const { labels, orphans: bad } = row(h, trimKept(h, n));
    assert.deepEqual([labels, bad], PRINTED.trim[n], `trim ${n}`);
  }
});

// Run with the lesson's trim.py (venv with langchain-core 1.9.7): naive -k for k = 1..8 and trim_messages for max_tokens 0..10.
const NAIVE = {
  1: [['System', 'AI'], []],
  4: [['System', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'], []],
  5: [['System', 'AI', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'], []],
  6: [['System', 'Tool[c1]', 'AI', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'], ['c1']],
  7: [['System', 'AI[c1]', 'Tool[c1]', 'AI', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'], []],
  8: [['System', 'Human', 'AI[c1]', 'Tool[c1]', 'AI', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'], []]
};
test('naive cuts of 1 and 4 to 8 messages, as the lesson\'s function gives them: only -2 and -6 leave an orphan', () => {
  for (const [k, expected] of Object.entries(NAIVE)) {
    const { labels, orphans: bad } = row(h, naiveKept(h, Number(k)));
    assert.deepEqual([labels, bad], expected, `naive -${k}`);
  }
});

test('trim_messages for every budget from 0 to 10: the system message alone up to 4, the last turn from 5 to 8, both turns from 9', () => {
  const last = ['System', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'];
  const all = ['System', 'Human', 'AI[c1]', 'Tool[c1]', 'AI', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'];
  const expected = { 0: ['System'], 1: ['System'], 2: ['System'], 3: ['System'], 4: ['System'], 5: last, 6: last, 7: last, 8: last, 9: all, 10: all };
  for (const [n, labels] of Object.entries(expected)) {
    const got = row(h, trimKept(h, Number(n)));
    assert.deepEqual(got.labels, labels, `trim ${n}`);
    assert.deepEqual(got.orphans, [], `trim ${n} has no orphans`);
  }
});

test('trim never starts a kept part on anything but a human message, and never leaves an orphan, at any budget', () => {
  for (let n = 0; n <= 12; n += 1) {
    const kept = trimKept(h, n);
    assert.deepEqual(orphans(pick(h, kept)), []);
    const first = startsWith(h, kept);
    assert.ok(first === null || first === 'Human', `trim ${n} starts with ${first}`);
  }
});

test('orphans resets at every AI message: a result after the wrong call is an orphan, and an answered call is not', () => {
  const a = { kind: 'AI', calls: ['x'] };
  const b = { kind: 'AI', calls: ['y'] };
  assert.deepEqual(orphans([a, { kind: 'Tool', id: 'x' }]), []);
  assert.deepEqual(orphans([a, b, { kind: 'Tool', id: 'x' }]), ['x']);
  assert.deepEqual(orphans([{ kind: 'Tool', id: 'z' }]), ['z']);
});

test('the stand-in\'s refusal is Program 3\'s wording with the first orphan\'s id; nothing is refused when there is no orphan', () => {
  assert.equal(standIn(['c2']), 'Error code: 400 - stand-in: tool message c2 answers no tool call before it');
  assert.equal(standIn(['c1', 'c2']), 'Error code: 400 - stand-in: tool message c1 answers no tool call before it');
  assert.equal(standIn([]), null);
});

test('naive -3 starts with an AI message and not a human question, as the lesson notes', () => {
  assert.equal(startsWith(h, naiveKept(h, 3)), 'AI');
  assert.equal(startsWith(h, trimKept(h, 4)), null);
});
