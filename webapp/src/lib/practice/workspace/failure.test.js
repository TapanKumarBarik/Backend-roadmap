import test from 'node:test';
import assert from 'node:assert/strict';
import { diffParts, firstFailure, parseGotExpected, tally } from './failure.js';

test('the harness\'s "got X, expected Y" is split, and any other message is not', () => {
  assert.deepEqual(parseGotExpected('got None, expected [0, 1]'), { got: 'None', expected: '[0, 1]' });
  assert.deepEqual(parseGotExpected('got [1, 2], expected [2, 1]'), { got: '[1, 2]', expected: '[2, 1]' });
  assert.deepEqual(parseGotExpected("got 'a, expected b', expected 'c'"), { got: "'a, expected b'", expected: "'c'" });
  assert.equal(parseGotExpected('1 < 0 is not true'), null);
  assert.equal(parseGotExpected('ValueError: Bad date (line 3 of your code)'), null);
  assert.equal(parseGotExpected(undefined), null);
});

test('what differs is marked and the shared start and end are not', () => {
  const d = diffParts('[1, 2, 3]', '[1, 2, 4]');
  assert.equal(d.same, false);
  assert.deepEqual(d.left, ['[1, 2, ', '3', ']']);
  assert.deepEqual(d.right, ['[1, 2, ', '4', ']']);
  assert.deepEqual(diffParts('x', 'x'), { same: true, left: ['x', '', ''], right: ['x', '', ''] });
});

test('the marked part starts at a boundary, so a number is never cut in half', () => {
  const d = diffParts('[10, 200]', '[10, 250]');
  assert.deepEqual(d.left, ['[10, ', '200', ']']);
  assert.deepEqual(d.right, ['[10, ', '250', ']']);
});

test('one text inside the other, and texts with nothing in common', () => {
  const d = diffParts('[1, 2]', '[1, 2, 3]');
  assert.equal(d.left.join(''), '[1, 2]');
  assert.equal(d.right.join(''), '[1, 2, 3]');
  assert.ok(d.right[1].includes('3'));
  const e = diffParts('None', '[0, 1]');
  assert.deepEqual(e.left, ['', 'None', '']);
  assert.deepEqual(e.right, ['', '[0, 1]', '']);
});

test('the parts always join back to the text', () => {
  for (const [a, b] of [['abc', 'abd'], ['', 'x'], ['x', ''], ['aXb', 'aYYb'], ['[[1], [2]]', '[[1], [3]]'], ['aaa', 'aa']]) {
    const d = diffParts(a, b);
    assert.equal(d.left.join(''), a);
    assert.equal(d.right.join(''), b);
  }
});

test('the first failure and the tally', () => {
  const results = [{ ok: true }, { ok: false }, { ok: false }, { ok: true }];
  assert.equal(firstFailure(results), 1);
  assert.equal(firstFailure([{ ok: true }]), -1);
  assert.equal(firstFailure(null), -1);
  assert.deepEqual(tally(results), { passed: 2, total: 4, all: false });
  assert.deepEqual(tally([{ ok: true }]), { passed: 1, total: 1, all: true });
  assert.deepEqual(tally([]), { passed: 0, total: 0, all: false });
});
