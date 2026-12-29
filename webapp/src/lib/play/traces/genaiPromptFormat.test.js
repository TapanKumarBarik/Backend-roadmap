import test from 'node:test';
import assert from 'node:assert/strict';
import { pyFixed } from './genaiPromptFormat.js';

test('an exact tie rounds to even, as Python does: 90.25 -> 90.2, 90.75 -> 90.8, 0.0625 -> 0.062, 0.1875 -> 0.188', () => {
  assert.equal(pyFixed(90.25, 1), '90.2');
  assert.equal(pyFixed(90.75, 1), '90.8');
  assert.equal(pyFixed(0.0625, 3), '0.062');
  assert.equal(pyFixed(0.1875, 3), '0.188');
  assert.equal(pyFixed(2.5, 0), '2');
  assert.equal(pyFixed(3.5, 0), '4');
});

test('everything else is toFixed: 0.95^2 x 100 is 90.2 in Python and 90.25 exactly here', () => {
  assert.equal(pyFixed(100 * 0.95 ** 2, 1), '90.2');
  assert.equal(pyFixed(0.1, 3), '0.100');
  assert.equal(pyFixed(98.76, 1), '98.8');
  assert.equal(pyFixed(0, 1), '0.0');
  assert.equal(pyFixed(1, 3), '1.000');
  assert.equal(pyFixed(66.35, 1), (66.35).toFixed(1));
});
