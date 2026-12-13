import { test } from 'node:test';
import assert from 'node:assert/strict';
import { annotationsFor, escapeAnnotation, failedTests } from './failedTests.mjs';

// What `node --test --test-reporter=tap` prints for one passing, one failing (multi-line error), one throwing (single-line error) and one skipped test.
const TAP = [
  'TAP version 13',
  '# Subtest: a passing test',
  'ok 1 - a passing test',
  '  ---',
  '  duration_ms: 0.4',
  '  ...',
  '# Subtest: a test that fails on a value',
  'not ok 2 - a test that fails on a value',
  '  ---',
  '  duration_ms: 0.5',
  "  failureType: 'testCodeFailure'",
  '  error: |-',
  '    the sum is wrong',
  '    ',
  '    2 !== 3',
  '    ',
  "  code: 'ERR_ASSERTION'",
  '  ...',
  '# Subtest: a test that throws',
  'not ok 3 - a test that throws',
  '  ---',
  "  error: 'locator.click: Timeout 30000ms exceeded.'",
  "  code: 'ERR_TEST_FAILURE'",
  '  ...',
  '# Subtest: a skipped test',
  'ok 4 - a skipped test # SKIP',
  '1..4',
  '# fail 2'
].join('\n');

test('the failed tests are found with the first lines of their error; passing and skipped ones are not', () => {
  assert.deepEqual(failedTests(TAP), [
    { name: 'a test that fails on a value', error: 'the sum is wrong / 2 !== 3' },
    { name: 'a test that throws', error: 'locator.click: Timeout 30000ms exceeded.' }
  ]);
});

test('a log without failures gives no annotations', () => {
  assert.deepEqual(annotationsFor('ok 1 - fine\n1..1\n# fail 0'), []);
  assert.deepEqual(annotationsFor(''), []);
});

test('an annotation names the test and its error on one line, with the characters GitHub reserves escaped', () => {
  const [first] = annotationsFor(TAP);
  assert.equal(first, '::error title=Browser test failed::a test that fails on a value -- the sum is wrong / 2 !== 3');
  assert.equal(escapeAnnotation('100%\nnext\r'), '100%25%0Anext%0D');
});

test('a failure with no error block is still named, and a long error is cut', () => {
  assert.deepEqual(failedTests('not ok 7 - no details'), [{ name: 'no details', error: '' }]);
  const long = `not ok 1 - slow\n  ---\n  error: '${'x'.repeat(2000)}'\n  ...`;
  const [annotation] = annotationsFor(long);
  assert.ok(annotation.length < 600, 'the message is cut');
  assert.match(annotation, /…$/);
});

test('past the limit the rest are counted, not listed', () => {
  const many = Array.from({ length: 13 }, (_, i) => `not ok ${i + 1} - test ${i + 1}`).join('\n');
  const commands = annotationsFor(many, 10);
  assert.equal(commands.length, 11);
  assert.match(commands[10], /3 more failed tests/);
});
