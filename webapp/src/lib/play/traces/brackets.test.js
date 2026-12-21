import test from 'node:test';
import assert from 'node:assert/strict';
import { bracketRun } from './brackets.js';

const slow = (s) => {
  let t = s;
  for (;;) {
    const u = t.replaceAll('()', '').replaceAll('[]', '').replaceAll('{}', '');
    if (u === t) return t === '';
    t = u;
  }
};

test('the examples of the lecture: ([]{}) and {[()]} are balanced, ([) ] and (( are not', () => {
  assert.equal(bracketRun('([]{})').balanced, true);
  assert.equal(bracketRun('{[()]}').balanced, true);
  assert.equal(bracketRun('([)]').balanced, false);
  assert.equal(bracketRun('((').balanced, false);
});

test('a wrong kind stops the run at once, with the bracket that was on top', () => {
  const run = bracketRun('([)]');
  const last = run.steps[run.steps.length - 1];
  assert.equal(last.kind, 'wrong');
  assert.equal(last.i, 2);
  assert.equal(last.opener, '[');
});

test('a closing bracket with nothing open is the last step, and brackets never closed end as open', () => {
  assert.equal(bracketRun('())').steps.at(-1).kind, 'stray');
  assert.equal(bracketRun('(()').steps.at(-1).kind, 'open');
  assert.deepEqual(bracketRun('(()').steps.at(-1).stack, ['(']);
});

test('the stack is never deeper than the string, and the counts add up on a balanced string', () => {
  const run = bracketRun('([]{})');
  assert.equal(run.pushes, 3);
  assert.equal(run.pops, 3);
  assert.equal(run.deepest, 2);
});

test('the run agrees with deleting pairs over and over, on every string of up to 6 brackets', () => {
  const chars = '()[]{}';
  const walk = (prefix, left) => {
    assert.equal(bracketRun(prefix).balanced, slow(prefix), prefix);
    if (left) for (const c of chars) walk(prefix + c, left - 1);
  };
  walk('', 6);
});
