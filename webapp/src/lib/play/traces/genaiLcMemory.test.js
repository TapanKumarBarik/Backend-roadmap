import test from 'node:test';
import assert from 'node:assert/strict';
import { ANSWER, NAME_SIZES, PER_TURN, QUESTION, SUMMARISE, closedForm, messagesAt, nameTest, percent, perTurn, promptAt, storedAtEnd, total } from './genaiLcMemory.js';

// The expected values are what lesson 07 printed: Program 3 (twenty turns), its change-one-thing answer (a window of 12), and the lab's sweep over the conversation of Section 3.
const at = (series, turns = [1, 5, 10, 15, 20]) => turns.map((k) => series[k - 1]);

test('Program 3, keep everything: 18, 158, 333, 508, 683 tokens at turns 1, 5, 10, 15, 20; 7,010 in all; 40 messages stored', () => {
  assert.deepEqual(at(perTurn()), [18, 158, 333, 508, 683]);
  assert.equal(total(), 7010);
  assert.equal(storedAtEnd(), 40);
  assert.equal(messagesAt(20), 39);
});

test('the lesson\'s closed form: n*a + d*n(n-1)/2 with a = 18, d = 35 is 360 + 35 x 190 = 7,010, for 700 tokens of new text: ten times as much', () => {
  assert.equal(QUESTION, 18);
  assert.equal(PER_TURN, 35);
  assert.equal(ANSWER, 17);
  assert.equal(closedForm(20), 360 + 35 * 190);
  assert.equal(closedForm(20), total());
  assert.equal(Math.round(total() / (20 * PER_TURN)), 10);
  assert.equal(closedForm(20), 7010);
});

test('Program 3, keep the last 6 messages: 18, 105, 105, 105, 105 at the five turns, 1,944 in all (28 percent of the first), 7 messages stored', () => {
  assert.deepEqual(at(perTurn(6)), [18, 105, 105, 105, 105]);
  assert.equal(total(6), 1944);
  assert.equal(percent(total(6), total()), 28);
  assert.equal(storedAtEnd(6), 7);
  assert.equal(promptAt(3, 6), 88, 'after turn 3 the prompt is 105 at every turn: turn 3 still has five messages');
  assert.equal(promptAt(4, 6), 105);
});

test('the change-one-thing answer: a window of 12 gives 18, 158, 210, 210, 210, 3,573 in all and 13 messages kept', () => {
  assert.deepEqual(at(perTurn(12)), [18, 158, 210, 210, 210]);
  assert.equal(total(12), 3573);
  assert.equal(storedAtEnd(12), 13);
});

test('a window that is not smaller than the list keeps everything', () => {
  assert.deepEqual(perTurn(39), perTurn());
  assert.deepEqual(perTurn(100), perTurn());
  assert.equal(storedAtEnd(39), 40);
});

test('Program 3, summarise at 12 messages: a recorded result (five points, 2,712 in all, 39 percent of keeping everything, 4 summariser calls)', () => {
  assert.deepEqual(SUMMARISE.points, { 1: 18, 5: 158, 10: 206, 15: 101, 20: 136 });
  assert.equal(SUMMARISE.total, 2712);
  assert.equal(percent(SUMMARISE.total, total()), 39);
  assert.deepEqual(SUMMARISE.summariserCalls, [715, 728, 728, 728]);
  assert.equal(SUMMARISE.stored, 8);
  assert.deepEqual([SUMMARISE.trigger, SUMMARISE.keep], [12, 4]);
});

test('the conversation of Section 3 is 17 messages and the lab\'s whole-conversation size is 77 tokens', () => {
  assert.equal(NAME_SIZES.length, 17);
  assert.equal(nameTest(null).tokens, 77);
  assert.equal(nameTest(null).answer, 'Your name is Priya.');
});

test('lab step 1: keep 6 -> 26 tokens and no name; keep 10 -> 44; keep 16 -> 71; keep 17 -> 77 and the name; keep 6 with the first message pinned -> 29 and the name', () => {
  const row = (w, pin) => { const r = nameTest(w, pin); return [r.answer, r.tokens]; };
  assert.deepEqual(row(6, false), ['I do not know your name.', 26]);
  assert.deepEqual(row(10, false), ['I do not know your name.', 44]);
  assert.deepEqual(row(16, false), ['I do not know your name.', 71]);
  assert.deepEqual(row(17, false), ['Your name is Priya.', 77]);
  assert.deepEqual(row(6, true), ['Your name is Priya.', 29]);
});

test('the boundary: every window below 17 forgets the name, 17 keeps it; pinning keeps it at every size from 2 up', () => {
  for (let w = 1; w <= 16; w += 1) assert.equal(nameTest(w, false).remembers, false, `window ${w}`);
  assert.equal(nameTest(17, false).remembers, true);
  for (let w = 2; w <= 17; w += 1) assert.equal(nameTest(w, true).remembers, true, `pinned window ${w}`);
  assert.equal(nameTest(6, true).kept.length, 6);
  assert.deepEqual(nameTest(6, true).kept, [0, 12, 13, 14, 15, 16]);
});
