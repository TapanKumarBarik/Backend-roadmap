import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_ROWS, need, plan, printed, smallestLimit } from './genaiApiBudget.js';

// Expected lines are what Section 4.1 of lesson 05 printed (and what running its program here printed): one line for each of the twelve calls.
const PRINTED = [
  'answer finish=stop   billed output=  340 (hidden   300, visible 40)',
  'answer finish=stop   billed output=  940 (hidden   900, visible 40)',
  'EMPTY  finish=length billed output= 1000 (hidden  1000, visible  0)',
  'EMPTY  finish=length billed output=  500 (hidden   500, visible  0)',
  'EMPTY  finish=length billed output=  900 (hidden   900, visible  0)',
  'cut    finish=length billed output=  920 (hidden   900, visible 20)',
  'answer finish=stop   billed output=  940 (hidden   900, visible 40)',
  'answer finish=stop   billed output=  940 (hidden   900, visible 40)',
  'answer finish=stop   billed output=  940 (hidden   900, visible 40)',
  'answer finish=stop   billed output= 1840 (hidden  1800, visible 40)',
  'EMPTY  finish=length billed output= 2000 (hidden  2000, visible  0)',
  'cut    finish=length billed output=   30 (hidden     0, visible 30)'
];

test('the twelve rows of the lesson are reproduced character for character', () => {
  assert.equal(LESSON_ROWS.length, PRINTED.length);
  LESSON_ROWS.forEach((r, i) => assert.equal(printed(r.effort, r.task, r.limit), PRINTED[i], `${r.effort} ${r.task} ${r.limit}`));
});

test('same limit, rising effort: with a limit of 1,000 low and medium answer and high is empty yet billed in full', () => {
  assert.deepEqual(['low', 'medium', 'high'].map((e) => plan(e, 'easy', 1000).tag), ['answer', 'answer', 'EMPTY']);
  assert.equal(plan('high', 'easy', 1000).billed, 1000);
  assert.equal(plan('high', 'easy', 1000).needed, 2400);
});

test('same effort, rising limit: 500 and 900 are empty, 920 cuts at 20 of 40 words, 940 is the first whole answer and 2,000 pays no more', () => {
  const rows = [500, 900, 920, 940, 2000].map((l) => plan('medium', 'easy', l));
  assert.deepEqual(rows.map((r) => r.tag), ['EMPTY', 'EMPTY', 'cut', 'answer', 'answer']);
  assert.deepEqual(rows.map((r) => r.visible), [0, 0, 20, 40, 40]);
  assert.deepEqual(rows.map((r) => r.billed), [500, 900, 920, 940, 940]);
});

test('a harder task multiplies the hidden need: 900, 1,800 and 3,600 at medium effort, and a limit of 2,000 fails the hard one', () => {
  assert.deepEqual(['easy', 'medium', 'hard'].map((t) => need('medium', t)), [900, 1800, 3600]);
  assert.deepEqual(['easy', 'medium', 'hard'].map((t) => plan('medium', t, 2000).tag), ['answer', 'answer', 'EMPTY']);
});

test('the smallest limit that gives the whole answer is the hidden need plus 40, and it is the first limit that answers', () => {
  assert.equal(smallestLimit('medium', 'easy'), 940);
  for (const [effort, task] of [['low', 'easy'], ['medium', 'easy'], ['high', 'easy'], ['medium', 'hard'], ['none', 'easy']]) {
    const s = smallestLimit(effort, task);
    assert.equal(plan(effort, task, s).tag, 'answer');
    assert.notEqual(plan(effort, task, s - 1).tag, 'answer');
  }
});

test('a model that does not think first, with a limit of 30, is cut at 30 words with no hidden token', () => {
  assert.deepEqual(plan('none', 'hard', 30), { needed: 0, hidden: 0, visible: 30, finished: false, tag: 'cut', finish: 'length', billed: 30 });
});
