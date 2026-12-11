import test from 'node:test';
import assert from 'node:assert/strict';
import { charTable, reverseSwaps, expandCentres } from './strings.js';

// The numbers below are the ones lecture 21 prints (the codes of Hello, the swaps of stressed and level, the comparisons of the centres), so the pieces and the lecture cannot drift apart.

test('Hello, 42! as codes: the letters flip case, the other characters stay when only letters are flipped', () => {
  const rows = charTable('Hello, 42!', false);
  assert.deepEqual(rows.map((r) => r.code), [72, 101, 108, 108, 111, 44, 32, 52, 50, 33]);
  assert.deepEqual(rows.map((r) => r.flippedCh).join(''), 'hELLO, 42!');
  assert.deepEqual(rows.map((r) => r.kind), ['capital', 'small', 'small', 'small', 'small', 'other', 'space', 'digit', 'digit', 'other']);
  assert.equal(rows[0].bits, '01001000');
  assert.equal(rows[1].bits, '01100101');
  assert.ok(rows.every((r) => !r.damaged));
  assert.equal(rows.filter((r) => r.changed).length, 5, 'only the five letters changed');
});

test('flipping the bit of every character damages the digit 1 (code 49 becomes 17, a control code) and leaves the letters right', () => {
  const rows = charTable('a1Z', true);
  assert.deepEqual(rows.map((r) => r.flipped), [65, 17, 122], 'the lecture prints 65 17 122');
  assert.equal(rows[1].flippedCh, null, 'code 17 is not printable');
  assert.deepEqual(rows.map((r) => r.damaged), [false, true, false]);
  assert.deepEqual(charTable('a1Z', false).map((r) => r.flipped), [65, 49, 122]);
});

test('the ranges: A is 65 and a is 97, they differ by the bit worth 32, a digit is its value plus 48, the space is 32', () => {
  const [A, a, zero, space, tilde] = charTable('Aa0 ~', false);
  assert.equal(A.code ^ a.code, 32);
  assert.equal(a.code - A.code, 32);
  assert.equal(zero.code, 48);
  assert.equal(space.code, 32);
  assert.equal(tilde.code, 126);
  assert.equal(A.bits[2], '0', 'the bit worth 32 is the third from the left, off in A');
  assert.equal(a.bits[2], '1', 'and on in a');
});

test('only printable ASCII is kept, at most 12 characters', () => {
  assert.equal(charTable('café \u{1F600}!', false).map((r) => r.ch).join(''), 'caf !');
  assert.equal(charTable('abcdefghijklmnop', false).length, 12);
  assert.deepEqual(charTable('', true), []);
});

test('stressed takes 4 swaps and becomes desserts, level takes 2 and keeps its middle letter, a single letter and nothing take none', () => {
  const stressed = reverseSwaps('stressed');
  assert.equal(stressed.result, 'desserts');
  assert.equal(stressed.swaps, 4);
  assert.deepEqual(stressed.steps.map((s) => s.chars.join('')), ['stressed', 'dtresses', 'deressts', 'desesrts', 'desserts', 'desserts']);
  assert.equal(reverseSwaps('level').swaps, 2);
  assert.equal(reverseSwaps('level').result, 'level');
  assert.deepEqual(reverseSwaps('level').steps.at(-1), { kind: 'done', left: 2, right: 2, chars: ['l', 'e', 'v', 'e', 'l'], swaps: 2 }, 'the pointers meet on the middle letter');
  assert.equal(reverseSwaps('a').swaps, 0);
  assert.equal(reverseSwaps('').swaps, 0);
  assert.equal(reverseSwaps('').result, '');
  assert.equal(reverseSwaps('algorithm').result, 'mhtirogla');
  assert.equal(reverseSwaps('algorithm').swaps, 4);
});

test('a reversal swaps the pairs the steps name: the first and last, then inward', () => {
  const run = reverseSwaps('stressed');
  const pairs = run.steps.filter((s) => s.kind === 'swap').map((s) => [s.left, s.right]);
  assert.deepEqual(pairs, [[0, 7], [1, 6], [2, 5], [3, 4]]);
  assert.deepEqual(run.steps.map((s) => s.swaps), [0, 1, 2, 3, 4, 4]);
});

test('abacdc: the longest palindrome is aba, found in 15 comparisons over 11 centres', () => {
  const run = expandCentres('abacdc');
  assert.equal(run.best, 'aba');
  assert.equal(run.centres, 11);
  assert.equal(run.checks, 15, 'the lecture prints 15 for the expansion');
  assert.equal(run.steps.length, 1 + 11 + 1);
});

test('xabbay: abba from the gap between the two b, 17 comparisons; the first of two equal palindromes wins', () => {
  const run = expandCentres('xabbay');
  assert.equal(run.best, 'abba');
  assert.equal(run.checks, 17, 'the lecture prints 17');
  const gap = run.steps.find((s) => s.kind === 'centre' && s.centre === 5);
  assert.deepEqual([gap.from, gap.left, gap.right, gap.length, gap.stop], [[2, 3], 1, 4, 4, [0, 5]], 'x and y end it');
  assert.equal(expandCentres('abacdc').bestStart, 0, 'aba and cdc are both 3 long and aba is first');
  assert.equal(expandCentres('abc').best, 'a', 'every palindrome is one letter: the leftmost');
  assert.equal(expandCentres('cbbd').best, 'bb');
});

test('the lecture\'s large counts: 100 equal letters make 5,050 comparisons and 26 different letters make 75', () => {
  const same = expandCentres('a'.repeat(100));
  assert.equal(same.checks, 5050);
  assert.equal(same.bestLength, 100);
  assert.equal(expandCentres('abcdefghijklmnopqrstuvwxyz').checks, 75);
});

test('the answer is a longest palindromic substring, checked against trying every substring, on small random texts', () => {
  let seed = 11;
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed; };
  const isPal = (s) => s === [...s].reverse().join('');
  for (let t = 0; t < 400; t += 1) {
    const n = 1 + (next() % 10);
    const text = Array.from({ length: n }, () => 'ab'[next() % 2]).join('');
    let best = '';
    for (let i = 0; i < n; i += 1) for (let j = i; j < n; j += 1) if (isPal(text.slice(i, j + 1)) && j - i + 1 > best.length) best = text.slice(i, j + 1);
    assert.equal(expandCentres(text).best, best, text);
  }
});

test('an empty text and a single letter', () => {
  assert.equal(expandCentres('').best, '');
  assert.equal(expandCentres('').centres, 0);
  assert.equal(expandCentres('x').best, 'x');
  assert.equal(expandCentres('x').checks, 1, 'the one centre compares the letter with itself');
  assert.equal(expandCentres('').steps.length, 2);
});
