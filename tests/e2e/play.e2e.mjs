// The interactive pieces inside a lecture (lib/play): each one loads when it is about to be seen, answers a click with what the algorithm really does, and keeps the
// page whole on a phone. Runs against the built site (npm run preview). The lecture is the tests' own (one marker per piece, served as a lesson page), not a
// lecture of the SDE Program: a lecture changes whenever it is edited.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, launchBrowser, openFixtureLesson } from './support.mjs';
import { PLAYS } from '../../webapp/src/lib/play/registry.js';
import { BLURBS } from '../../webapp/src/lib/play/blurbs.js';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = Object.keys(PLAYS); // every piece there is: a new piece is mounted, fitted to a phone and checked for touch size without anyone adding it here
const LECTURE = ['# A page for the tests', '', ...NAMES.flatMap((name) => ['## ' + name, '', 'Some text before it.', '', `<!-- play: ${name} -->`, '', 'Some text after it.', ''])].join('\n');

async function open(width = 1280, height = 1000) {
  const { context, page, goto, problems } = await openFixtureLesson(browser, LECTURE, { width, height });
  await goto();
  await page.locator('.lec-play').first().waitFor({ timeout: 30000 });
  return { context, page, problems };
}

/** The piece called `name`, scrolled to and filled in (they are loaded when they come near the screen). */
async function piece(page, name) {
  const figure = page.locator(`.lec-play[data-play="${name}"]`);
  await figure.scrollIntoViewIfNeeded();
  await page.waitForFunction((n) => document.querySelector(`.lec-play[data-play="${n}"]`)?.dataset.mounted === 'yes', name, { timeout: 15000 });
  return figure;
}

test('a piece is only loaded when it is about to be seen, and fills the frame that was drawn with text for a reader without scripts', async () => {
  const { context, page } = await open(1280, 700);
  const mounted = () => page.evaluate(() => [...document.querySelectorAll('.lec-play')].filter((f) => f.dataset.mounted === 'yes').map((f) => f.dataset.play));
  assert.ok((await mounted()).length < NAMES.length, 'the pieces far down the page are not loaded yet');
  const last = await piece(page, 'doors');
  assert.equal(await last.locator('.lec-play__fallback').count(), 0, 'the sentence for a reader without scripts is gone once the piece is there');
  assert.ok(await last.locator('.dr__door').count() === 100, 'a hundred doors');
  await context.close();
});

test('the bit toggler: flipping a switch changes the number, and an operation does what the operator does', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'bit-toggler');
  const read = (label) => figure.locator('.bt__read').evaluateAll((els, wanted) => els.find((el) => el.querySelector('dt').textContent === wanted).querySelector('dd').textContent.trim(), label); // "Signed" is also inside "Unsigned", so the label is matched whole
  assert.equal(await read('Unsigned'), '10', '90 & 15 starts as 10');
  await figure.locator('.bt__row').first().locator('button.bt__bit').first().click(); // the 128 switch of A: 90 becomes 218
  assert.match(await figure.locator('.bt__row').first().locator('.bt__num').innerText(), /^= 218\s+\(0xDA\)$/);
  assert.equal(await read('Unsigned'), '10', '218 & 15 is still 10: the mask keeps only the low four bits');
  await figure.locator('.bt__op', { hasText: 'A ^ B' }).click();
  assert.equal(await read('Binary'), '11010101', '218 ^ 15');
  assert.equal(await read('Signed'), '-43');
  await figure.locator('.bt__op', { hasText: '~A' }).click();
  assert.equal(await figure.locator('.bt__row').nth(1).isHidden(), true, 'a one-operand operation has no row B');
  assert.equal(await read('Unsigned'), '37', '~218 in eight bits is 255 - 218');
  await figure.getByRole('button', { name: 'Reset' }).click();
  assert.equal(await read('Unsigned'), '10');
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('a step-through starts at the start, goes forward and back, ends on the answer, and the slider and the arrow keys agree with the buttons', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'xor-cancel');
  const caption = () => figure.locator('.lec-step__caption').innerText();
  const position = () => figure.locator('.lec-step__pos').innerText();
  assert.match(await caption(), /Every number appears twice except one/);
  assert.equal(await figure.getByRole('button', { name: /Back/ }).isDisabled(), true, 'nothing before the start');
  await figure.getByRole('button', { name: /Next/ }).click();
  assert.match(await position(), /^Number 1 of \d+$/);
  assert.match(await caption(), /^0 \^ \d+ = \d+\./, 'the first number is XORed into 0');
  await figure.getByRole('button', { name: /Back/ }).click();
  assert.match(await caption(), /Every number appears twice/);
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.equal(await figure.getByRole('button', { name: /Next/ }).isDisabled(), true, 'nothing after the end');
  assert.match(await caption(), /is the number without a partner/);
  const single = await figure.locator('.xc__line[data-line="after"] .xc__dec').innerText();
  const list = (await figure.locator('.xc__chip').allInnerTexts()).map(Number);
  const counts = new Map();
  for (const x of list) counts.set(x, (counts.get(x) || 0) + 1);
  assert.deepEqual([...counts].filter(([, n]) => n === 1).map(([x]) => x), [Number(single)], 'what is left is the number that appears once');
  await page.keyboard.press('Home');
  assert.match(await position(), /^Number 0 of \d+$/);
  await figure.getByRole('button', { name: 'New list' }).click();
  assert.match(await caption(), /Every number appears twice/, 'a new list starts again at the start');
  await context.close();
});

test('the base converter, the circle and the doors say what the lectures say', async () => {
  const { context, page } = await open();
  const converter = await piece(page, 'base-converter');
  await converter.locator('.lec-input').fill('13');
  await converter.getByRole('button', { name: /Binary/ }).click();
  await converter.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.match(await converter.locator('.lec-step__caption').innerText(), /13 in base 2 is 1101\./, 'the lecture\'s own example: 13 is 1101');
  await converter.getByRole('button', { name: /Hex/ }).click();
  await converter.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.match(await converter.locator('.lec-step__caption').innerText(), /13 in base 16 is D\./);

  const circle = await piece(page, 'josephus');
  await circle.locator('.lec-input').fill('100');
  await circle.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  const words = await circle.locator('.lec-step__caption').innerText();
  assert.match(words, /Person 73 is the one left\./, 'the lecture: 100 people, every second one leaves, 73 is left');
  assert.match(words, /100 = 64 \+ 36, so the survivor is 2 × 36 \+ 1 = 73/);
  assert.equal(await circle.locator('.jo__p.is-last').count(), 1, 'one person is marked as the one left');

  const doors = await piece(page, 'doors');
  await doors.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  const shown = await doors.locator('.dr__door.is-open').evaluateAll((els) => els.map((el) => Number(el.dataset.door)));
  assert.deepEqual(shown, [1, 4, 9, 16, 25, 36, 49, 64, 81, 100], 'the perfect squares are the doors left open');
  await doors.locator('.dr__door[data-door="36"]').hover();
  assert.match(await doors.locator('.dr__info').innerText(), /Door 36 is flipped 9 times, on passes 1, 2, 3, 4, 6, 9, 12, 18, 36/);
  await context.close();
});

test('the clock: a is a count of steps, and reducing before adding or multiplying gives the same remainder', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'mod-clock');
  const slider = (n) => figure.locator('input[type=range]').nth(n);
  await slider(0).fill('12');
  await slider(1).fill('50');
  await slider(2).fill('29');
  assert.match(await figure.locator('.mc__equation').innerText(), /50 = 4 × 12 \+ 2, so 50 mod 12 = 2/);
  assert.equal(await figure.locator('.mc__same').count(), 2, 'both ways agree, for the sum and for the product');
  const results = (await figure.locator('.mc__result').allInnerTexts()).map((t) => t.replace(/\D+$/, '').trim());
  assert.deepEqual(results, ['7', '7', '10', '10'], '(50 + 29) mod 12 and (50 × 29) mod 12');
  await context.close();
});

test('on a phone every piece fits the screen: nothing makes the page scroll sideways, and every control is big enough to touch', async () => {
  const { context, page } = await open(390, 844);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 390, `${name} is ${box.width}px wide on a 390px screen`);
    const small = await figure.locator('button.ui-btn:visible, .lec-step__range:visible').evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().height < 28).map((el) => el.className));
    assert.deepEqual(small, [], `${name} has no control shorter than 28px`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'the page does not scroll sideways');
  await context.close();
});

test('with reduced motion asked for, nothing in a piece animates', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const figure = await piece(page, 'doors');
  const longest = await figure.locator('.dr__door').first().evaluate((el) => Math.max(...getComputedStyle(el).transitionDuration.split(',').map(parseFloat)));
  assert.ok(longest < 0.01, `a door changes at once (its longest transition is ${longest}s)`); // the site's own reduced-motion rule makes it a microsecond, not exactly 0
  await context.close();
});

test('lecture 4: the budget says which ways fit a second, the pairs loop finds 36 has 9 factors in 6 steps, and trial division stops at the first factor', async () => {
  const { context, page } = await open();
  const budget = await piece(page, 'work-budget');
  const flag = (way) => budget.locator(`.wb__row[data-way="${way}"] .wb__flag`).innerText();
  await budget.locator('input[type=range]').fill('12');
  assert.equal((await flag('n')).toLowerCase(), 'too slow', "Riya's loop to 10¹²");
  assert.equal((await flag('sqrt')).toLowerCase(), 'fits', 'the loop up to the square root');
  assert.match(await budget.locator('.wb__line').innerText(), /n = 10¹², a loop over every number takes about 2\.8 hours; a loop up to √n takes about 10 ms/);
  await budget.getByRole('button', { name: /10⁵ values/ }).click();
  assert.equal((await flag('n2')).toLowerCase(), 'too slow', 'every pair of 10⁵ values');
  assert.equal((await flag('nlogn')).toLowerCase(), 'fits', 'one sort of 10⁵ values');

  const factors = await piece(page, 'factor-pairs');
  await factors.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.match(await factors.locator('.lec-step__caption').innerText(), /36 has 9 factors, found in 6 steps; a loop over 1 to 36 takes 36/, "the lecture's table: n = 36");
  assert.deepEqual((await factors.locator('.ds__chips--out .ds__chip').allInnerTexts()).map(Number), [1, 2, 3, 4, 6, 9, 12, 18, 36]);
  assert.deepEqual(await factors.locator('.ds__chips:not(.ds__chips--out) .ds__chip').allInnerTexts(), ['1 × 36', '2 × 18', '3 × 12', '4 × 9', '6 × 6']);
  await factors.locator('.lec-input').fill('97');
  await factors.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.match(await factors.locator('.lec-step__caption').innerText(), /97 has 2 factors, found in 9 steps/, "the lecture's table: n = 97");

  const prime = await piece(page, 'prime-test');
  const finish = async () => { await prime.locator('.lec-step__stage').focus(); await page.keyboard.press('End'); return prime.locator('.ds__verdict'); };
  let verdict = await finish();
  assert.match(await verdict.innerText(), /91 = 7 × 13/, '91 looks prime and is not');
  assert.match((await verdict.getAttribute('class')) || '', /is-composite/);
  assert.equal(await prime.locator('.ds__cell.is-yes').innerText(), '7', 'it stopped at the first factor');
  await prime.getByRole('button', { name: '97', exact: true }).click();
  verdict = await finish();
  assert.match(await verdict.innerText(), /97 is prime/);
  assert.match((await verdict.getAttribute('class')) || '', /is-prime/);
  await prime.getByRole('button', { name: '1', exact: true }).click();
  verdict = await finish();
  assert.match(await verdict.innerText(), /below 2/, '1 is not prime');
  assert.equal(await prime.locator('.ds__check.is-hit').innerText(), 'n < 2', 'the easy case that decided it');
  await context.close();
});

test('lecture 6: the two tricks print what the lecture prints for 180, Kernighan runs once per 1 bit, and counting visits every subset', async () => {
  const { context, page } = await open();
  const lowest = await piece(page, 'lowest-bit');
  const number = (row) => lowest.locator('.bt__row').nth(row).locator('.bt__num').innerText();
  assert.match(await number(0), /^= 180\s+\(0xB4\)$/);
  assert.match(await number(2), /^= 176\s+\(0xB0\)$/, 'n & (n - 1) clears the lowest 1');
  assert.match(await number(4), /^= 4\s+\(0x04\)$/, 'n & -n keeps only the lowest 1');
  assert.equal(await lowest.locator('.bt__row').nth(0).locator('.bt__bit.is-mark').count(), 1, 'the lowest 1 bit of n is ringed');
  await lowest.getByRole('button', { name: '0', exact: true }).click();
  assert.match(await lowest.locator('.bt__note').innerText(), /0 has no 1 bit/);
  await lowest.getByRole('button', { name: '128', exact: true }).click();
  assert.match(await number(4), /^= 128\s+\(0x80\)$/, 'a power of two is its own lowest bit');

  const counter = await piece(page, 'bit-counter');
  await counter.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.match(await counter.locator('.lec-step__caption').innerText(), /4 ones, in 4 steps; shifting through every bit takes 8/);
  await counter.locator('.lec-input').fill('255');
  await counter.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.match(await counter.locator('.lec-step__caption').innerText(), /8 ones, in 8 steps/, 'all eight bits are 1: Kernighan has no advantage');
  await counter.locator('.lec-input').fill('0');
  assert.match(await counter.locator('.lec-step__caption').innerText(), /no 1 bits/, '0 does not run the loop');

  const subsets = await piece(page, 'subset-masks');
  await subsets.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.match(await subsets.locator('.lec-step__caption').innerText(), /111 \(7\): the 1 bits pick ham, olives, peppers\. That is all 8 masks/);
  assert.equal(await subsets.locator('.sm__chip.is-visited').count(), 8, 'every mask was visited');
  await subsets.getByRole('button', { name: '4', exact: true }).click();
  await subsets.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  assert.equal(await subsets.locator('.sm__chip').count(), 16, 'four items, sixteen subsets');
  assert.match(await subsets.locator('.lec-step__caption').innerText(), /all 16 masks/);
  await context.close();
});

/** Presses End on a step-through's stage (it jumps to the last step) and reads the caption there. */
async function finish(page, figure) {
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('End');
  return figure.locator('.lec-step__caption').innerText();
}

test('lecture 7: the halving count is the logarithm, and the biggest term takes the whole of 3n² + 5n + 7', async () => {
  const { context, page } = await open();
  const halving = await piece(page, 'halving');
  assert.match(await finish(page, halving), /1,000 reached 1 after 9 halvings/);
  await halving.getByRole('button', { name: '1,000,000,000,000', exact: true }).click();
  assert.match(await finish(page, halving), /reached 1 after 39 halvings/, 'a trillion takes 39 halvings, not a trillion steps');
  const terms = await piece(page, 'term-share');
  await terms.getByRole('button', { name: '1,000,000', exact: true }).click();
  assert.match(await terms.innerText(), /3,000,005,000,007 steps, and 3n² is 100\.00% of them/);
  await context.close();
});

test('lecture 10: an item is in (i + 1) × (n − i) subarrays and the shares add up to 92; Kadane ends at 6 and an all-negative list still answers', async () => {
  const { context, page } = await open();
  const contribution = await piece(page, 'contribution');
  assert.match(await contribution.innerText(), /a\[2\] = 4 is in 9 subarrays/);
  assert.match(await contribution.innerText(), /3×5 \+ 1×8 \+ 4×9 \+ 1×8 \+ 5×5 = 92/);
  assert.equal(await contribution.locator('.ct__cell.is-in').count(), 9, 'nine of the fifteen subarrays contain the middle item');
  await contribution.getByRole('button', { name: /item 0: 3/ }).click();
  assert.match(await contribution.innerText(), /a\[0\] = 3 is in 5 subarrays/);
  assert.equal(await contribution.locator('.ct__cell.is-in').count(), 5);
  const kadane = await piece(page, 'kadane');
  assert.match(await finish(page, kadane), /The largest sum is 6, from a\[3\] to a\[6\] = \[4, -1, 2, 1\]/);
  await kadane.getByRole('button', { name: 'All negative' }).click();
  assert.match(await finish(page, kadane), /The largest sum is -1, from a\[1\]/, 'the best of all negative items is the least negative one');
  await context.close();
});

test('lecture 11: a range sum is one subtraction of two prefix sums, a difference array turns four updates into the final array, and carrying the A count finds the pairs', async () => {
  const { context, page } = await open();
  const range = await piece(page, 'prefix-range');
  assert.match(await range.innerText(), /sum\(a\[1\.\.5\]\) = P\[6\] − P\[1\] = 3 − 3 = 0/);
  await range.getByRole('button', { name: 'a[0..6]', exact: true }).click();
  assert.match(await range.innerText(), /P\[7\] − P\[0\] = 5 − 0 = 5/);
  await range.getByRole('button', { name: /The array a, item 2/ }).click();
  assert.match(await range.innerText(), /range starts at a\[2\]/);
  await range.getByRole('button', { name: /The array a, item 4/ }).click();
  assert.match(await range.innerText(), /sum\(a\[2\.\.4\]\) = P\[5\] − P\[2\] = 12 − 2 = 10/);

  const diff = await piece(page, 'difference-array');
  assert.match(await finish(page, diff), /Reading the array back is one pass over D/);
  assert.deepEqual(await diff.locator('.ar').nth(0).locator('.ar__v').allInnerTexts(), ['-3', '10', '0', '8', '0', '-10', '2', '-2', '-5'], 'D after the four updates');
  assert.deepEqual(await diff.locator('.ar').nth(1).locator('.ar__v').allInnerTexts(), ['-3', '7', '7', '15', '15', '5', '7', '5'], 'the running sum of D is the array');

  const carry = await piece(page, 'carry-forward');
  assert.match(await finish(page, carry), /One pass of 7 steps found 5 pairs/);
  await carry.getByRole('button', { name: 'AAAGGG', exact: true }).click();
  const caption = await finish(page, carry);
  assert.match(caption, /found 9 pairs/);
  assert.match(caption, /15 comparisons/, 'trying every pair of six positions');
  await context.close();
});

test('lecture 12: the leaders are 7, 6, 5, 1, the least window is [8, 1, 1], and the even-sum subarrays number 13', async () => {
  const { context, page } = await open();
  const leaders = await piece(page, 'leaders');
  const caption = await finish(page, leaders);
  assert.match(caption, /left to right: 7, 6, 5, 1/);
  assert.match(caption, /12 comparisons/);
  const windows = await piece(page, 'sliding-window');
  await windows.getByRole('button', { name: /Next/ }).click();
  assert.match(await windows.locator('.sw-state').innerText(), /i = 3.*start = 1/);
  assert.equal(await windows.locator('.sw-active').count(), 5);
  const slid = await finish(page, windows);
  assert.match(await windows.locator('.sw-state').innerText(), /start = 2.*Keep earlier/);
  assert.equal(await windows.locator('.sw-active').count(), 3);
  assert.match(slid, /The least sum is 10, from the window starting at 2: \[8, 1, 1\]/);
  assert.match(slid, /3\.33/);
  await windows.getByRole('button', { name: '2', exact: true }).click();
  assert.match(await finish(page, windows), /The least sum is 2, from the window starting at 3: \[1, 1\]/);
  const pairs = await piece(page, 'prefix-pairs');
  assert.match(await finish(page, pairs), /5 even prefixes make 10 pairs and 3 odd ones make 3: 13 subarrays/);
  await context.close();
});

test('lecture 13: the spiral reads what the lecture prints, a quarter turn sends (i, j) to (j, n − 1 − i), and a diagonal keeps i − j', async () => {
  const { context, page } = await open();
  const spiral = await piece(page, 'spiral-walk');
  assert.match(await finish(page, spiral), /\[1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7\]/);
  await spiral.getByRole('button', { name: 'Taller than wide' }).click();
  assert.match(await finish(page, spiral), /\[1, 2, 4, 6, 5, 3\]/);
  await spiral.getByRole('button', { name: 'A single row' }).click();
  assert.match(await finish(page, spiral), /The guard top <= bottom/);

  const turn = await piece(page, 'rotate-90');
  const turned = await finish(page, turn);
  assert.match(turned, /clockwise sends \(i, j\) to \(j, n − 1 − i\): \(0, 1\) → \(1, 2\)/);
  assert.deepEqual(await turn.locator('.mx__cell .ar__v').allInnerTexts(), ['7', '4', '1', '8', '5', '2', '9', '6', '3']);
  await turn.getByRole('button', { name: 'Anticlockwise' }).click();
  assert.match(await turn.locator('.lec-step__caption').innerText(), /anticlockwise sends \(i, j\) to \(n − 1 − j, i\): \(0, 1\) → \(1, 0\)/);
  assert.deepEqual(await turn.locator('.mx__cell .ar__v').allInnerTexts(), ['3', '6', '9', '2', '5', '8', '1', '4', '7']);

  const lines = await piece(page, 'line-through');
  assert.match(await lines.innerText(), /M\[1\]\[2\] = 7\. Every cell on its diagonal has the same i − j, which is -1: 3 cells, 2, 7, 12\. A 3 × 4 matrix has 6 diagonals/);
  await lines.getByRole('button', { name: 'Row', exact: true }).click();
  assert.match(await lines.innerText(), /4 cells, 5, 6, 7, 8\. A 3 × 4 matrix has 3 rows/);
  await context.close();
});

test('lecture 14: the staircase finds 390 in 4 looks and gives up on 250 after 7, the ring turn gives the transposed-and-reversed matrix, and the rain water is 13', async () => {
  const { context, page } = await open();
  const stairs = await piece(page, 'staircase');
  assert.match(await finish(page, stairs), /found, after 4 looks of the 16 cells/);
  await stairs.getByRole('button', { name: '360', exact: true }).click();
  assert.match(await finish(page, stairs), /after 6 looks/);
  await stairs.getByRole('button', { name: '250', exact: true }).click();
  assert.match(await finish(page, stairs), /left the grid after 7 looks of the 16 cells, so the price is not there/);

  const ring = await piece(page, 'ring-rotate');
  assert.match(await finish(page, ring), /Every cell has moved exactly once/);
  assert.deepEqual(await ring.locator('.mx__cell .ar__v').allInnerTexts(), ['13', '9', '5', '1', '14', '10', '6', '2', '15', '11', '7', '3', '16', '12', '8', '4']);

  const rain = await piece(page, 'rain-water');
  assert.match(await finish(page, rain), /13 units in all/);
  assert.equal(await rain.locator('.mx__cell.is-range').count(), 13, 'thirteen cells of water');
  assert.equal(await rain.locator('.mx__cell.is-hit').count(), 16, 'the bars are 3 + 0 + 2 + 0 + 4 + 1 + 0 + 2 + 3 + 1 = 16 cells');
  await context.close();
});

test('lecture 15: Euclid reaches 21 and the lcm 23,562, a column title is base 26 with no zero, and two rectangles that only touch do not overlap', async () => {
  const { context, page } = await open();
  const euclid = await piece(page, 'euclid');
  const caption = await finish(page, euclid);
  assert.match(caption, /gcd\(1,071, 462\) = 21, in 3 divisions/);
  assert.match(caption, /lcm = 1,071 \/ 21 × 462 = 23,562/);
  await euclid.getByRole('button', { name: '4, 6', exact: true }).click();
  assert.match(await finish(page, euclid), /gcd\(4, 6\) = 2/);

  const columns = await piece(page, 'column-titles');
  assert.match(await finish(page, columns), /n = 1 × 26 \+ 1 = 27\. AA is column 27/, 'it opens on AA, the first title with two letters');
  await columns.getByRole('button', { name: 'A', exact: true }).click();
  assert.match(await finish(page, columns), /A is column 1/);
  await columns.getByRole('button', { name: 'XFD', exact: true }).click();
  assert.match(await finish(page, columns), /XFD is column 16,384/);
  await columns.getByRole('button', { name: 'Number → title' }).click();
  assert.match(await finish(page, columns), /column 27 is AA/);
  await columns.getByRole('button', { name: '26', exact: true }).click();
  const z = await finish(page, columns);
  assert.match(z, /26 − 1 = 25, and divmod\(25, 26\) = \(0, 25\)/, 'subtract 1 first: there is no zero digit');
  assert.match(z, /column 26 is Z/);

  const rectangles = await piece(page, 'rectangles');
  assert.match(await rectangles.innerText(), /Shared area: max\(2, 0\) × max\(2, 0\) = 4\. The area is positive, so they overlap/);
  await rectangles.getByRole('button', { name: 'Share an edge' }).click();
  assert.match(await rectangles.innerText(), /The area is 0, so they do not overlap: touching along an edge or at a corner does not count/);
  await context.close();
});

test('lecture 17: the three sorts count what the lecture prints, the comparator is the only rule that writes the largest number, and the flag sort ends sorted in 4 swaps', async () => {
  const { context, page } = await open();
  const lab = await piece(page, 'sort-lab');
  const pairsLeft = () => lab.locator('.ar__meter').nth(2).locator('.ar__n').innerText();
  assert.equal(await pairsLeft(), '13', 'the shuffled list starts with 13 pairs out of order');
  assert.match(await finish(page, lab), /Sorted: 28 comparisons and 5 moves\. Selection sort always makes 28 comparisons/);
  assert.equal(await pairsLeft(), '0');
  await lab.getByRole('button', { name: 'Bubble' }).click();
  assert.match(await finish(page, lab), /Sorted: 25 comparisons and 13 moves\. Each move removed exactly one pair/);
  await lab.getByRole('button', { name: 'Insertion' }).click();
  assert.match(await finish(page, lab), /Sorted: 18 comparisons and 13 moves/);
  await lab.getByRole('button', { name: 'Already sorted' }).click();
  assert.match(await finish(page, lab), /Sorted: 7 comparisons and 0 moves/, 'insertion sort on a sorted list is one comparison for each value after the first');
  await lab.getByRole('button', { name: 'Reversed' }).click();
  assert.match(await finish(page, lab), /Sorted: 28 comparisons and 28 moves/);
  await lab.locator('input.lec-input').fill('9 4 7');
  assert.match(await finish(page, lab), /Sorted: 3 comparisons and 2 moves/, 'a list of your own: 9 4 7 has pairs (9, 4) and (9, 7) out of order');

  const rules = await piece(page, 'comparator-lab');
  const joined = () => rules.locator('.cm__num').nth(0).innerText();
  assert.equal(await joined(), '3430953', 'the biggest number first is the lecture\'s first wrong answer');
  assert.equal(await rules.locator('.cm__num').nth(1).innerText(), '9534330');
  await rules.getByRole('button', { name: 'Text, Z to A' }).click();
  assert.equal(await joined(), '9534303', 'close, but 3 and 30 are in the wrong order');
  await rules.getByRole('button', { name: 'a + b beats b + a' }).click();
  assert.equal(await joined(), '9534330');
  assert.match(await rules.locator('.cm__note').innerText(), /This rule gives it\./);
  assert.deepEqual(await rules.locator('.ar__chip').allInnerTexts(), ['9', '5', '34', '3', '30']);
  await rules.getByRole('button', { name: 'All zeros' }).click();
  assert.equal(await joined(), '0', 'zeros written one after another are one 0, not 000');
  await rules.locator('input.lec-input').fill('7');
  assert.match(await rules.locator('.cm__hint').innerText(), /at least two whole numbers/);
  assert.equal(await joined(), '0', 'one number is not a list: the last good answer stays');

  const flag = await piece(page, 'dutch-flag');
  assert.match(await flag.locator('.lec-step__caption').innerText(), /Three pointers on a list of 6/);
  assert.match(await finish(page, flag), /sorted after 6 looks and 4 swaps/);
  assert.equal((await flag.locator('.ar__v').allInnerTexts()).join(''), '001122');
  await flag.getByRole('button', { name: 'All 2s' }).click();
  assert.match(await finish(page, flag), /sorted after 6 looks and 6 swaps/, 'each 2 is swapped to the back, the last one with itself');
  await flag.locator('input.lec-input').fill('1203');
  assert.equal(await flag.locator('input.lec-input').inputValue(), '120', 'only 0, 1 and 2 are kept');
  assert.equal((await flag.locator('.ar__v').allInnerTexts()).length, 3);
  await context.close();
});

test('lecture 18: the scan counts 9 pairs in 5 looks, the cheapest height is the median and not the average, and each value is the largest of 2^i subsets', async () => {
  const { context, page } = await open();
  const scan = await piece(page, 'pair-scan');
  assert.match(await scan.locator('.lec-step__caption').innerText(), /The list is sorted\. A pair is allowed when its sum is at most 10/);
  assert.match(await finish(page, scan), /The pointers have met: 9 pairs in 5 comparisons\. Trying every pair would take 15\./);
  await scan.getByRole('button', { name: 'Four equal' }).click();
  assert.match(await finish(page, scan), /6 pairs in 3 comparisons/, 'four equal values: 3 + 2 + 1');
  await scan.getByRole('button', { name: 'Nothing fits' }).click();
  assert.match(await finish(page, scan), /0 pairs in 4 comparisons/);
  await scan.getByRole('button', { name: "The lecture's six" }).click();
  await scan.locator('input.lec-input').fill('5');
  assert.match(await finish(page, scan), /2 pairs in 5 comparisons/, 'a smaller limit on the same list');

  const heights = await piece(page, 'median-lab');
  const total = () => heights.locator('.ar__meter .ar__n').innerText();
  assert.equal(await total(), '20', 'the target starts on the lowest height, 1: 6 + 0 + 8 + 3 + 3');
  await heights.getByRole('button', { name: 'Go to the median' }).click();
  assert.equal(await total(), '11');
  assert.match(await heights.locator('.md__note').first().innerText(), /This target is as cheap as it gets: 11 moves\./);
  await heights.getByRole('button', { name: 'Four heights' }).click();
  await heights.locator('input[type="range"]').fill('3');
  assert.equal(await total(), '14');
  assert.match(await heights.locator('.md__note').first().innerText(), /costs 2 moves more than the cheapest/);
  await heights.locator('input[type="range"]').fill('8');
  assert.equal(await total(), '12', 'every target from 4 to 8 costs the same');
  await heights.getByRole('button', { name: 'One far away' }).click();
  await heights.getByRole('button', { name: 'Go to the average' }).click();
  assert.equal(await total(), '1,499', 'the average, 251, drags toward the far height');
  assert.match(await heights.locator('.md__note--quiet').innerText(), /costs 1,499 moves, 500 more than the median/);
  await heights.getByRole('button', { name: 'Go to the median' }).click();
  assert.equal(await total(), '999');

  const roles = await piece(page, 'subset-roles');
  assert.equal(await roles.locator('.sr__chip').count(), 7, 'three values have seven non-empty subsets');
  assert.match(await roles.locator('.lec-step__caption').innerText(), /3 values have 7 non-empty subsets/);
  await roles.getByRole('button', { name: 'Next →' }).click();
  assert.match(await roles.locator('.lec-step__caption').innerText(), /1 is the largest in 1 subset: it may take any of the 0 smaller values, or none, which is 2⁰\. It is the smallest in 4: any of the 2 larger values, which is 2²\. It adds 1 × 1 − 1 × 4 = -3\./);
  assert.match(await finish(page, roles), /The total is 6, the same as adding up/);
  assert.equal(await roles.locator('.sr__chip.is-max, .sr__chip.is-both').count(), 4, 'the value 3 is the largest of 4 subsets');
  await roles.getByRole('button', { name: 'Four values' }).click();
  assert.equal(await roles.locator('.sr__chip').count(), 15);
  assert.match(await finish(page, roles), /The total is 51,/);
  await context.close();
});

test('lecture 19: eight keys in seven buckets give three collisions and 12 looks, two-sum stores after it looks, and a total seen twice closes the run a[2..5]', async () => {
  const { context, page } = await open();
  const table = await piece(page, 'hash-table');
  const meters = () => table.locator('.ar__meter .ar__n').allInnerTexts();
  assert.match(await table.locator('.lec-step__caption').innerText(), /8 keys will go into a table of 7 buckets/);
  assert.equal(await table.locator('.ht__row').count(), 7, 'one row for each bucket');
  for (let i = 0; i < 5; i += 1) await table.getByRole('button', { name: 'Next →' }).click();
  assert.match(await table.locator('.lec-step__caption').innerText(), /59 mod 7 = 3\. Bucket 3 is empty, so 59 goes in alone\./);
  await table.getByRole('button', { name: 'Next →' }).click();
  assert.match(await table.locator('.lec-step__caption').innerText(), /32 mod 7 = 4\. Bucket 4 already holds 18: a collision\. 32 joins the chain, and finding it later will take 2 looks\./);
  await table.getByRole('button', { name: 'Next →' }).click();
  assert.match(await table.locator('.lec-step__caption').innerText(), /31 mod 7 = 3\. Bucket 3 already holds 59: a collision\. 31 joins the chain, and finding it later will take 2 looks\./);
  assert.match(await finish(page, table), /All 8 keys are in, spread over 5 of 7 buckets\. The longest chain has 3\. Finding every key once takes 12 looks in all; one plain list of 8 would take 36\./);
  assert.deepEqual(await meters(), ['1.14', '3', '3'], 'load 8 / 7, the longest chain, and the keys that joined a used bucket: 31, 73 and 32');
  assert.deepEqual(await table.locator('.ht__row').nth(3).locator('.ht__chip').allInnerTexts(), ['59', '31', '73'], 'bucket 3');
  await table.getByRole('button', { name: 'Multiples of seven' }).click();
  assert.match(await finish(page, table), /spread over 1 of 7 buckets\. The longest chain has 8\. Finding every key once takes 36 looks in all; one plain list of 8 would take 36\./, 'every multiple of 7 has remainder 0');
  await table.locator('input.lec-input').fill('12');
  assert.match(await finish(page, table), /spread over 8 of 12 buckets\. The longest chain has 1\. Finding every key once takes 8 looks in all/, 'twelve buckets spread the same keys out');

  const lookup = await piece(page, 'pair-lookup');
  assert.match(await lookup.locator('.lec-step__caption').innerText(), /Find two values that add up to 9\./);
  assert.match(await finish(page, lookup), /7: the other half is 9 − 7 = 2\. Is 2 in the table\? Yes, at index 0\. So the values at 0 and 1, 2 and 7, add up to 9\. 2 lookups so far; a double loop could need up to 6 sums\./);
  await lookup.getByRole('button', { name: 'Not with itself' }).click();
  await lookup.getByRole('button', { name: 'Next →' }).click();
  assert.match(await lookup.locator('.lec-step__caption').innerText(), /3: the other half is 6 − 3 = 3\. The table is empty, so no\. Store 3 at index 0\./, 'the 3 looks before it is stored');
  assert.match(await finish(page, lookup), /4: the other half is 6 − 4 = 2\. Is 2 in the table\? Yes, at index 1\. So the values at 1 and 2/);
  await lookup.getByRole('button', { name: 'No pair' }).click();
  assert.match(await finish(page, lookup), /no pair adds up to 7\. 3 lookups; a double loop would have tried 3 sums\./);
  await lookup.getByRole('button', { name: "The lecture's four" }).click();
  await lookup.locator('input.lec-input').fill('18');
  assert.match(await finish(page, lookup), /So the values at 1 and 2, 7 and 11, add up to 18\. 3 lookups so far/, 'a different target on the same list');

  const totals = await piece(page, 'total-twice');
  const counts = () => totals.locator('.ar__meter .ar__n').allInnerTexts();
  assert.equal(await totals.locator('.ar').nth(1).locator('.ar__cell').count(), 10, 'nine values have ten running totals, P[0] to P[9]');
  for (let i = 0; i < 3; i += 1) await totals.getByRole('button', { name: 'Next →' }).click();
  assert.match(await totals.locator('.lec-step__caption').innerText(), /Total 0 after 3 values: seen before, at place 0\. The values between them \(3, 4, -7\) add up to zero: a run of 3\. The longest so far\./);
  assert.match(await finish(page, totals), /The longest run that adds up to zero is a\[2\.\.5\], -7, 1, 3, 3: 4 values\./);
  assert.deepEqual(await counts(), ['4', '3'], 'the longest run is 4, and three totals came round again');
  await totals.getByRole('button', { name: 'A zero by itself' }).click();
  assert.match(await finish(page, totals), /a\[1\.\.1\], 0: 1 value\./);
  await totals.getByRole('button', { name: 'No zero-sum run' }).click();
  assert.match(await finish(page, totals), /No total came round again, so no run of these values adds up to zero\./);
  assert.deepEqual(await counts(), ['0', '0']);
  await context.close();
});

test('lecture 20: a map of totals counts four runs of the stall\'s eight, a run is counted from its first number only, and a window deletes a key at zero', async () => {
  const { context, page } = await open();
  const count = await piece(page, 'prefix-count');
  const meters = (figure) => figure.locator('.ar__meter .ar__n').allInnerTexts();
  assert.match(await count.locator('.lec-step__caption').innerText(), /Count the runs of these 8 values that add up to 4\. The map starts with the total 0, seen once\./);
  assert.equal(await count.locator('.ar').nth(1).locator('.ar__cell').count(), 9, 'eight values have nine running totals');
  for (let i = 0; i < 3; i += 1) await count.getByRole('button', { name: 'Next →' }).click();
  assert.match(await count.locator('.lec-step__caption').innerText(), /3: the total becomes 4\. Look for 4 − 4 = 0\. 0 has been seen 1 time, so 1 run that adds up to 4 ends here: 2, -1, 3\. Then store 4\./);
  assert.match(await finish(page, count), /All 8 values are in: 4 runs add up to the sum, found with 8 lookups\. A double loop would try 36 runs\./);
  assert.deepEqual(await meters(count), ['4', '36']);
  await count.locator('input.lec-input').fill('0');
  assert.match(await finish(page, count), /All 8 values are in: 1 run adds up to the sum/, 'only the single 0 adds up to 0: a total never matches itself');
  await count.getByRole('button', { name: 'A run of zeros' }).click();
  assert.equal(await count.locator('input.lec-input').inputValue(), '0', 'the preset brings its own sum');
  assert.match(await finish(page, count), /All 4 values are in: 10 runs add up to the sum/, '4 + 3 + 2 + 1');

  const starts = await piece(page, 'run-starts');
  assert.match(await starts.locator('.lec-step__caption').innerText(), /9 different numbers, in the order they come\./);
  await starts.getByRole('button', { name: 'Next →' }).click();
  assert.match(await starts.locator('.lec-step__caption').innerText(), /41: 40 is in the set, so 41 is in the middle of a run\. Skip it: 1 look\./);
  await starts.getByRole('button', { name: 'Next →' }).click();
  assert.match(await starts.locator('.lec-step__caption').innerText(), /7: 6 is not in the set, so 7 starts a run\. Count up 7, 8, 9, and 10 is not in the set: a run of 3, 4 looks\./);
  assert.match(await finish(page, starts), /The longest run is 40, 41, 42, 43, 4 numbers, found with 18 looks\./);
  await starts.getByRole('button', { name: 'One scrambled run' }).click();
  assert.match(await finish(page, starts), /found with 20 looks\. Counted the other way it would take 55\./, '10 questions about starts and one walk of 10');
  assert.deepEqual(await meters(starts), ['20', '10', '55']);
  await starts.getByRole('button', { name: 'from every number' }).click();
  assert.match(await finish(page, starts), /found with 55 looks\. Counted the other way it would take 20\./, '10 + 9 + ... + 1');

  const slide = await piece(page, 'window-counts');
  assert.match(await slide.locator('.lec-step__caption').innerText(), /Windows of 4 neighbours over 10 numbers\./);
  for (let i = 0; i < 7; i += 1) await slide.getByRole('button', { name: 'Next →' }).click();
  assert.match(await slide.locator('.lec-step__caption').innerText(), /Add 3: its count is now 2\. Remove the 1 that leaves: its count falls to 0, so the key is deleted\. The window 3, 4, 2, 3 holds 3 different numbers\./);
  assert.deepEqual(await slide.locator('.pl__seen').first().locator('.pl__chip').allInnerTexts(), ['2 → 1', '3 → 2', '4 → 1'], 'the key 1 is gone');
  assert.match(await finish(page, slide), /Done: 3, 4, 4, 3, 3, 2, 2\. 16 updates in all; counting each of the 7 windows again would add 28 numbers\./);
  await slide.getByRole('button', { name: 'Deletes at zero' }).click();
  assert.equal(await slide.locator('input.lec-input').inputValue(), '3');
  assert.match(await finish(page, slide), /Done: 2, 3, 2, 1\. 9 updates in all; counting each of the 4 windows again would add 12 numbers\./);
  await context.close();
});

test('a crawler, who runs no script, gets every piece of every lecture as a captioned frame with its sentence (the browser bundle leaves the sentences out, so this reads the served page)', async () => {
  // The browser's own requests, not Node's fetch (which can fail to reach "localhost" where only one of its two addresses is served).
  const requests = await browser.newContext();
  const program = path.resolve('content/sde-program');
  let checked = 0;
  for (const trackFolder of fs.readdirSync(program).filter((name) => /^\d\d-/.test(name))) {
    const track = path.join(program, trackFolder);
    for (const folder of fs.readdirSync(track)) {
      const file = path.join(track, folder, 'README.md');
      if (!fs.existsSync(file)) continue;
      const names = [...fs.readFileSync(file, 'utf8').matchAll(/^<!--\s*play:\s*([a-z0-9-]+)\s*-->\s*$/gm)].map((m) => m[1]);
      if (!names.length) continue;
      const res = await requests.request.get(`${BASE}/sde-program/${trackFolder}/${folder}/`);
      assert.equal(res.status(), 200, folder);
      const html = await res.text();
      for (const name of names) {
        assert.ok(html.includes(`data-play="${name}"`), `${folder}: the frame of ${name} is in the served page`);
        assert.ok(html.includes(BLURBS[name]), `${folder}: the sentence of ${name} is in the served page`);
        checked += 1;
      }
    }
  }
  await requests.close();
  assert.ok(checked >= 12, `checked ${checked} pieces in the served pages`);
});

test('lecture 21: Hello is 72 101 108 108 111, flipping every character damages a digit, stressed takes 4 swaps, and the centres of abacdc take 15 comparisons', async () => {
  const { context, page } = await open();
  const codes = await piece(page, 'char-codes');
  const column = (n) => codes.locator(`.cc__table tbody tr td:nth-child(${n})`).allInnerTexts();
  assert.deepEqual(await column(2), ['72', '101', '108', '108', '111', '44', '32', '52', '50', '33'], 'Hello, 42! as codes');
  assert.deepEqual(await column(5), ['h (104)', 'E (69)', 'L (76)', 'L (76)', 'O (79)', 'unchanged', 'unchanged', 'unchanged', 'unchanged', 'unchanged']);
  assert.equal(await codes.locator('.cc__bit').count(), 10, 'the bit worth 32 is marked in every row');
  assert.match(await codes.locator('.cc__summary').innerText(), /5 of 10 characters are letters, and only those changed case\./);
  await codes.getByRole('button', { name: 'a1Z' }).click();
  await codes.getByRole('button', { name: 'every character' }).click();
  assert.deepEqual(await column(5), ['A (65)', '17: a control code, not printable', 'z (122)'], 'the digit 1 becomes code 17');
  assert.match(await codes.locator('.cc__summary').innerText(), /A character that is not a letter was changed: that is the damage of flipping every character\./);
  await codes.locator('input.sg__text').fill('Z');
  assert.deepEqual(await column(2), ['90']);

  const reverse = await piece(page, 'reverse-swaps');
  const meters = (figure) => figure.locator('.ar__meter .ar__n').allInnerTexts();
  assert.match(await reverse.locator('.lec-step__caption').innerText(), /8 characters in a list\./);
  for (let i = 0; i < 4; i += 1) await reverse.getByRole('button', { name: 'Next →' }).click();
  assert.match(await reverse.locator('.lec-step__caption').innerText(), /Swap place 3 and place 4: e and s change places\. That is swap 4 of 4\./);
  assert.match(await finish(page, reverse), /The pointers have met\. stressed reversed is desserts: 4 swaps\./);
  assert.deepEqual(await meters(reverse), ['4', '4']);
  await reverse.getByRole('button', { name: 'level' }).click();
  assert.match(await finish(page, reverse), /on the middle character v, which has no partner and stays\. level reversed is level: 2 swaps\./);
  await reverse.getByRole('button', { name: 'ab' }).click();
  assert.match(await finish(page, reverse), /ab reversed is ba: 1 swap\./);

  const centres = await piece(page, 'palindrome-centres');
  assert.match(await centres.locator('.lec-step__caption').innerText(), /6 characters have 11 centres/);
  await centres.getByRole('button', { name: 'Next →' }).click();
  await centres.getByRole('button', { name: 'Next →' }).click();
  await centres.getByRole('button', { name: 'Next →' }).click();
  assert.match(await centres.locator('.lec-step__caption').innerText(), /Centre 3 of 11: the character b at place 1\. It grows to aba \(3 characters\), then it reaches the end of the text\. 2 comparisons\. The longest so far\./);
  assert.match(await finish(page, centres), /All 11 centres tried with 15 comparisons\. The longest palindromic substring is aba, 3 characters; checking every substring would look at 21 of them\./);
  assert.deepEqual(await meters(centres), ['15', '3', '21']);
  await centres.getByRole('button', { name: 'xabbay' }).click();
  assert.match(await finish(page, centres), /with 17 comparisons\. The longest palindromic substring is abba, 4 characters/);
  await centres.getByRole('button', { name: 'cbbd' }).click();
  assert.match(await finish(page, centres), /is bb, 2 characters/, 'an even centre');
  await context.close();
});

test('lecture 22: factorial(4) holds five frames and returns 24, digit_sum(1729) takes four calls, and fib(25) makes 242,785 calls against 49', async () => {
  const { context, page } = await open();
  const trace = await piece(page, 'call-trace');
  const meters = (figure) => figure.locator('.ar__meter .ar__n').allInnerTexts();
  assert.match(await trace.locator('.lec-step__caption').innerText(), /factorial\(4\) will call itself on a smaller input/);
  for (let i = 0; i < 6; i += 1) await trace.getByRole('button', { name: 'Next →' }).click();
  assert.match(await trace.locator('.lec-step__caption').innerText(), /factorial\(0\) is a base case: it knows its answer, 1, without calling anything\./);
  assert.deepEqual(await meters(trace), ['5', '5', '5'], 'five calls waiting, the most there will be, five calls so far');
  assert.equal(await trace.locator('.rs__frame').count(), 5);
  await trace.getByRole('button', { name: 'Next →' }).click();
  assert.match(await trace.locator('.lec-step__caption').innerText(), /factorial\(0\) returns 1 to factorial\(1\)\. Its frame comes off the stack\./);
  assert.match(await finish(page, trace), /The first call has returned 24\. 5 calls in all, and at most 5 waiting at once\./);
  assert.equal(await trace.locator('.rs__frame').count(), 0, 'nothing is waiting at the end');
  await trace.getByRole('button', { name: 'digit_sum(n)' }).click();
  assert.match(await finish(page, trace), /The first call has returned 19\. 4 calls in all, and at most 4 waiting at once\./);
  await trace.locator('.lec-controls:not([hidden]) input.lec-input').fill('99999');
  assert.match(await finish(page, trace), /returned 45\. 5 calls in all/);
  await trace.getByRole('button', { name: 'fib(n)' }).click();
  assert.match(await finish(page, trace), /The first call has returned 3\. 9 calls in all, and at most 4 waiting at once\./);

  const repeats = await piece(page, 'fib-repeats');
  assert.deepEqual(await meters(repeats), ['55', '177', '19', '9'], 'fib(10): the value, the plain calls, the calls with answers written down, how many times as many');
  await repeats.getByRole('button', { name: '5', exact: true }).click();
  assert.deepEqual(await repeats.locator('.rs__chip').allInnerTexts(), ['fib(5) × 1', 'fib(4) × 1', 'fib(3) × 2', 'fib(2) × 3', 'fib(1) × 5', 'fib(0) × 3']);
  assert.deepEqual(await meters(repeats), ['5', '15', '9', '2']);
  await repeats.getByRole('button', { name: '20', exact: true }).click();
  assert.deepEqual(await meters(repeats), ['6,765', '21,891', '39', '561']);
  assert.equal(await repeats.locator('.rs__chip').count(), 0, 'too many to list');
  await repeats.locator('input.lec-input').fill('25');
  assert.deepEqual(await meters(repeats), ['75,025', '242,785', '49', '4,955']);
  await repeats.getByRole('button', { name: '30', exact: true }).click();
  assert.deepEqual(await meters(repeats), ['832,040', '2,692,537', '59', '45,636']);
  await context.close();
});

test('lecture 23: halving an exponent makes 11 calls for 1,000 against 1,001, the kth symbol of row 4 place 6 is 0 after 4 calls, and the Gray code of 3 bits is 000 001 011 010 110 111 101 100', async () => {
  const { context, page } = await open();
  const meters = (figure) => figure.locator('.ar__meter .ar__n').allInnerTexts();

  const power = await piece(page, 'power-steps');
  assert.deepEqual(await meters(power), ['1,001', '11', '2,047', '91'], 'n = 1,000: one factor at a time, halving, the half asked for twice, how many times fewer');
  assert.deepEqual(await power.locator('.rs__chip').allInnerTexts(), ['1,000', '500', '250', '125', '62', '31', '15', '7', '3', '1', '0']);
  assert.equal(await power.locator('.rs__chip.is-hit').count(), 6, 'the odd exponents: 125, 31, 15, 7, 3 and 1');
  await power.getByRole('button', { name: '10', exact: true }).click();
  assert.deepEqual(await meters(power), ['11', '5', '31', '2'], 'the lecture prints 11, 5 and 31 for n = 10');
  assert.deepEqual(await power.locator('.rs__chip').allInnerTexts(), ['10', '5', '2', '1', '0']);
  await power.locator('input.lec-input').fill('500');
  assert.deepEqual(await meters(power), ['501', '10', '1,023', '50'], 'and 501, 10 and 1,023 for n = 500');
  await power.getByRole('button', { name: '1,000,000', exact: true }).click();
  assert.deepEqual(await meters(power), ['1,000,001', '21', '2,097,151', '47,619']);
  await power.getByRole('button', { name: '1,000,000,000,000,000', exact: true }).click();
  assert.deepEqual(await meters(power), ['1,000,000,000,000,001', '51', '2,251,799,813,685,247', '19,607,843,137,255'], 'a quadrillion takes 51 calls, not a quadrillion');
  assert.ok((await power.locator('.rs__chip').count()) <= 9, 'a long chain is shortened');
  assert.match(await power.locator('.rs__note').innerText(), /50 halvings, and the base case/);

  const kth = await piece(page, 'kth-path');
  assert.match(await kth.locator('.lec-step__caption').innerText(), /Which symbol is at place 6 of row 4\?/);
  for (let i = 0; i < 3; i += 1) await kth.getByRole('button', { name: 'Next →' }).click();
  assert.match(await kth.locator('.lec-step__caption').innerText(), /Place 2 of row 2 came from place 1 of row 1: \(2 \+ 1\) \/\/ 2\. It asks that place\./);
  assert.deepEqual(await kth.locator('.rs__sym.is-path').allInnerTexts(), ['?', '?', '?'], 'the places on the way are questions until the answers come back');
  assert.match(await finish(page, kth), /Place 6 of row 4 is 0, found in 4 calls and without building a row\./);
  assert.deepEqual(await meters(kth), ['4', '0']);
  assert.deepEqual(await kth.locator('.rs__sym.is-known').allInnerTexts(), ['0', '1', '1', '0'], 'the symbols on the way: row 1 is 0, place 2 of row 2 is 1, place 3 of row 3 is 1, place 6 of row 4 is 0');
  await kth.getByRole('button', { name: '5', exact: true }).first().click();
  await kth.locator('.lec-controls input.lec-input').fill('11');
  assert.equal(await kth.locator('.rs__row').count(), 5, 'five rows');
  assert.match(await finish(page, kth), /Place 11 of row 5 is 0, found in 5 calls/);

  const gray = await piece(page, 'gray-reflect');
  assert.match(await finish(page, gray), /no two neighbours differ in more than one/);
  assert.deepEqual(await gray.locator('.rs__code').allInnerTexts(), ['000', '001', '011', '010', '110', '111', '101', '100']);
  assert.deepEqual(await meters(gray), ['8', '1']);
  assert.equal(await gray.locator('.rs__code.is-seam').count(), 2, 'the two numbers at the seam');
  await gray.locator('.lec-step__stage').focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 5; i += 1) await gray.getByRole('button', { name: 'Next →' }).click();
  assert.match(await gray.locator('.lec-step__caption').innerText(), /Write the same list backwards after it\. The two numbers at the seam are now the same number/);
  assert.deepEqual(await gray.locator('.rs__code').allInnerTexts(), ['0', '1', '1', '0']);
  await gray.getByRole('button', { name: '4', exact: true }).click();
  await finish(page, gray);
  assert.deepEqual((await gray.locator('.rs__code').allInnerTexts()).slice(8), ['1100', '1101', '1111', '1110', '1010', '1011', '1001', '1000']);
  assert.deepEqual(await meters(gray), ['16', '1']);
  await context.close();
});

test('lecture 23 on a phone: five rows of the grammar, 16 symbols across, fit the screen', async () => {
  const { context, page } = await open(390, 844);
  const kth = await piece(page, 'kth-path');
  await kth.getByRole('button', { name: '5', exact: true }).first().click();
  const fits = await kth.evaluate((el) => {
    const rows = [...el.querySelectorAll('.rs__syms')];
    const frame = el.getBoundingClientRect();
    return { widest: Math.max(...rows.map((r) => r.getBoundingClientRect().right)), right: frame.right, scrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  assert.ok(fits.widest <= fits.right, `the longest row ends at ${fits.widest}px, the frame at ${fits.right}px`);
  assert.equal(fits.scrolls, false, 'the page does not scroll sideways');
  await context.close();
});

test('lecture 24: three disks make 7 moves and the biggest disk moves fourth, five disks make 31; the tree of 2T(n / 2) + n costs 80 at n = 16 and every rule says who pays', async () => {
  const { context, page } = await open();
  const meters = (figure) => figure.locator('.ar__meter .ar__n').allInnerTexts();

  const hanoi = await piece(page, 'hanoi-moves');
  const pegDisks = (name) => hanoi.locator('.hn__col').nth('ABC'.indexOf(name)).locator('.hn__disk').allInnerTexts();
  assert.match(await hanoi.locator('.lec-step__caption').innerText(), /3 disks sit on peg A and all of them have to reach peg C/);
  assert.deepEqual(await meters(hanoi), ['0', '7', '–']);
  assert.deepEqual(await pegDisks('A'), ['3', '2', '1'], 'the biggest disk is at the bottom, listed first');
  for (let i = 0; i < 4; i += 1) await hanoi.getByRole('button', { name: 'Next →' }).click();
  assert.match(await hanoi.locator('.lec-step__caption').innerText(), /Move 4 of 7: disk 3 goes from peg A to peg C\. 4 is 100 in binary, with 2 zeros at the end, so the disk is 2 \+ 1 = 3\. It is the biggest disk, so the other 2 are all on peg B/);
  assert.deepEqual(await pegDisks('A'), []);
  assert.deepEqual(await pegDisks('B'), ['2', '1']);
  assert.deepEqual(await pegDisks('C'), ['3']);
  assert.deepEqual(await meters(hanoi), ['4', '7', '3']);
  assert.equal(await hanoi.locator('.hn__disk.is-moved').innerText(), '3', 'the disk that just moved is marked');
  assert.match(await finish(page, hanoi), /all 3 disks are on peg C\. 7 moves is 2\^3 − 1\. The recursion made 15 calls and never had more than 4 waiting/);
  assert.deepEqual(await pegDisks('C'), ['3', '2', '1']);
  await hanoi.getByRole('button', { name: '5', exact: true }).click();
  assert.deepEqual(await meters(hanoi), ['0', '31', '–']);
  assert.match(await finish(page, hanoi), /Move 31 of 31: disk 1 goes from peg \w to peg C, and all 5 disks are on peg C\. 31 moves is 2\^5 − 1\. The recursion made 63 calls and never had more than 6 waiting/);
  assert.deepEqual(await pegDisks('C'), ['5', '4', '3', '2', '1']);

  const tree = await piece(page, 'tree-levels');
  assert.deepEqual(await meters(tree), ['5', '80', '5'], 'the merge shape at n = 16: 5 levels, 80 steps, 80 / 16 = 5');
  assert.deepEqual(await tree.locator('.rs__lvlcost').allInnerTexts(), ['16', '16', '16', '16', '16']);
  assert.match(await tree.locator('.rs__note').last().innerText(), /every level pays: 80 steps over 5 levels/);
  await tree.getByRole('button', { name: '2T(n / 2) + 1', exact: true }).click();
  assert.deepEqual(await tree.locator('.rs__lvlcost').allInnerTexts(), ['1', '2', '4', '8', '16']);
  assert.deepEqual(await meters(tree), ['5', '31', '1.94']);
  assert.match(await tree.locator('.rs__note').last().innerText(), /The bottom level costs 16, as much as all the other levels together \(15\): the bottom pays/);
  await tree.getByRole('button', { name: 'T(n / 2) + n', exact: true }).click();
  assert.deepEqual(await tree.locator('.rs__lvlcost').allInnerTexts(), ['16', '8', '4', '2', '1']);
  assert.match(await tree.locator('.rs__note').last().innerText(), /The top level costs 16.*the top pays/);
  await tree.getByRole('button', { name: '2T(n − 1) + 1', exact: true }).click();
  assert.deepEqual(await meters(tree), ['16', '65,535', '4,095.94'], 'Hanoi at n = 16 costs 65,535');
  await tree.locator('.lec-controls input.lec-input').fill('999');
  assert.deepEqual(await meters(tree), ['20', '1,048,575', '52,428.75'], 'a rule that takes 1 off the size stops at 20 levels');
  await tree.getByRole('button', { name: 'T(n − 1) + n', exact: true }).click();
  assert.deepEqual(await meters(tree), ['20', '210', '10.5'], 'slicing: 20 × 21 / 2');
  await tree.getByRole('button', { name: '2T(n / 2) + n', exact: true }).click();
  await tree.getByRole('button', { name: '1,048,576', exact: true }).click();
  assert.deepEqual(await meters(tree), ['21', '22,020,096', '21'], 'n log n + n for a million: 21 levels of 1,048,576');
  await context.close();
});

test('lecture 24 on a phone: five disks on three pegs, and a tree of twenty levels, fit the screen', async () => {
  const { context, page } = await open(390, 844);
  const hanoi = await piece(page, 'hanoi-moves');
  await hanoi.getByRole('button', { name: '5', exact: true }).click();
  await finish(page, hanoi);
  const tree = await piece(page, 'tree-levels');
  await tree.getByRole('button', { name: '2T(n − 1) + 1', exact: true }).click();
  await tree.locator('.lec-controls input.lec-input').fill('20');
  const fits = await page.evaluate(() => {
    const frames = [...document.querySelectorAll('.lec-play[data-play="hanoi-moves"], .lec-play[data-play="tree-levels"]')];
    return { out: frames.filter((f) => [...f.querySelectorAll('*')].some((e) => e.getBoundingClientRect().right > f.getBoundingClientRect().right + 1)).map((f) => f.dataset.play), scrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  assert.deepEqual(fits.out, [], 'nothing sticks out of its frame');
  assert.equal(fits.scrolls, false, 'the page does not scroll sideways');
  await context.close();
});

test('lecture 25: take or leave finds 8 subsets in 15 calls for 3 items and 16 in 31 for 4, the undo is shown, and the walk changes one item a step in Gray order (7 changes) and 11 in counting order', async () => {
  const { context, page } = await open();
  const meters = (figure) => figure.locator('.ar__meter .ar__n').allInnerTexts();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const choices = await piece(page, 'subset-choices');
  assert.match(await caption(choices), /3 items, a to c\. Each one is left out or taken, so there are 8 subsets/);
  for (let i = 0; i < 3; i += 1) await next(choices);
  assert.match(await caption(choices), /A call decides about item c\. So far: a left out, b left out\./);
  assert.deepEqual(await choices.locator('.sc__item').allInnerTexts(), ['a\nleft out', 'b\nleft out', 'c\ndeciding']);
  await next(choices);
  assert.match(await caption(choices), /Every item is decided: nothing taken\. That is subset number 1\./);
  await next(choices);
  assert.match(await caption(choices), /c taken\. That is subset number 2\./);
  assert.equal(await choices.locator('.rs__chip.is-hit').innerText(), 'c');
  await next(choices);
  assert.match(await caption(choices), /Both choices for item c are done, and c is no longer taken, so the call for item b finds the list as it left it\./);
  assert.match(await finish(page, choices), /All 8 subsets were found in 15 calls, and never more than 4 were waiting at once\./);
  assert.deepEqual(await choices.locator('.rs__chip').allInnerTexts(), ['–', 'c', 'b', 'bc', 'a', 'ac', 'ab', 'abc'], 'the order of the lecture: leave comes first');
  assert.deepEqual(await meters(choices), ['15', '1', '8']);
  await choices.getByRole('button', { name: '4', exact: true }).click();
  assert.match(await finish(page, choices), /All 16 subsets were found in 31 calls, and never more than 5 were waiting at once\./);

  const walk = await piece(page, 'subset-walk');
  assert.match(await caption(walk), /3 items worth 3, 5, 9, so 8 masks\. In Gray order each mask is k xor \(k >> 1\)/);
  assert.deepEqual(await meters(walk), ['–', '0', '0']);
  assert.match(await finish(page, walk), /Step 7: the mask is 7 xor 3 = 100, one item changes: the lowest 1 bit of 7 \(111\) is bit 0\. Item a \(3\) leaves\. The sum is 9\. All 8 subsets are visited, with 7 changes in all: one for every step\./);
  assert.deepEqual(await meters(walk), ['1', '7', '9']);
  await walk.getByRole('button', { name: 'Counting', exact: true }).click();
  assert.deepEqual(await meters(walk), ['–', '0', '0']);
  for (let i = 0; i < 4; i += 1) await next(walk);
  assert.match(await caption(walk), /Step 4: the mask counts from 011 to 100, and 3 items change\. Item c \(9\) enters and item a \(3\), item b \(5\) leave\. The sum is 9\./);
  assert.deepEqual(await meters(walk), ['3', '7', '9'], 'the biggest jump: three items change at once');
  assert.match(await finish(page, walk), /with 11 changes in all, and at most 3 at once\./);
  assert.equal(await walk.locator('.sw__item.is-in').count(), 3, 'mask 111: every item is in');
  await walk.getByRole('button', { name: '4', exact: true }).click();
  assert.match(await finish(page, walk), /with 26 changes in all, and at most 4 at once\./);
  await walk.getByRole('button', { name: 'Gray', exact: true }).click();
  assert.match(await finish(page, walk), /with 15 changes in all: one for every step\./);
  await context.close();
});

test('lecture 26: the search for 9 takes 48 calls with no cut and 10 with the cuts, a target one short of the total is cut only by the second cut (127 against 13), and abcab has 28 different subsequences', async () => {
  const { context, page } = await open();
  const meters = (figure) => figure.locator('.ar__meter .ar__n').allInnerTexts();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const search = await piece(page, 'subsequence-search');
  assert.match(await caption(search), /The numbers are 3, 34, 4, 12, 5, 2 and the target is 9\. Each call decides about one number: it takes it first, then leaves it\. Nothing is cut/);
  assert.match(await finish(page, search), /Found 3 \+ 4 \+ 2 = 9 in 48 calls, of the 127 calls of the whole tree\./);
  assert.deepEqual(await meters(search), ['48', '9', '127']);
  assert.equal(await search.locator('.sc__item.is-take').count(), 3, '3, 4 and 2 are taken');
  await search.getByRole('button', { name: 'Cut when over', exact: true }).click();
  assert.match(await finish(page, search), /Found 3 \+ 4 \+ 2 = 9 in 10 calls, of the 127 calls of the whole tree\./);
  await search.getByRole('button', { name: 'Both cuts', exact: true }).click();
  for (let i = 0; i < 3; i += 1) await next(search);
  assert.match(await caption(search), /Call 3: the sum is 37, past 9\. The numbers are positive, so taking more only makes it bigger: cut, with no calls below\./);
  assert.match(await search.locator('.ss__verdict').innerText(), /cut: over the target/);
  await search.getByRole('button', { name: '4, 18, 6, 20, 8, 22 to make 31', exact: true }).click();
  assert.match(await finish(page, search), /No subsequence adds up to 31: 83 calls, of the 127 calls of the whole tree\./);
  await search.getByRole('button', { name: 'Cut when over', exact: true }).click();
  assert.match(await finish(page, search), /No subsequence adds up to 31: 93 calls/);
  await search.getByRole('button', { name: '7, 5, 11, 3, 9, 6 to make 40', exact: true }).click();
  assert.match(await finish(page, search), /No subsequence adds up to 40: 127 calls, of the 127 calls of the whole tree\./, 'the first cut never happens: no sum is over 40 before the last level');
  await search.getByRole('button', { name: 'Both cuts', exact: true }).click();
  assert.match(await finish(page, search), /No subsequence adds up to 40: 13 calls, of the 127 calls of the whole tree\./);
  assert.match(await search.locator('.lec-step__caption').innerText(), /13 calls/);

  const distinct = await piece(page, 'distinct-subsequences');
  assert.match(await caption(distinct), /The word is abcab\. So far the only subsequence is the empty one, so the count is 1\./);
  for (let i = 0; i < 4; i += 1) await next(distinct);
  assert.match(await caption(distinct), /Letter a: it goes after all 8 subsequences, but 1 of the results were made the last time a was read, when the count was 1\. So 8 \+ \(8 − 1\) = 2 × 8 − 1 = 15\./);
  assert.equal(await distinct.locator('.rs__chip').count(), 15);
  assert.equal(await distinct.locator('.rs__chip.is-hit').count(), 7, 'seven new subsequences, the eighth was there already');
  assert.match(await finish(page, distinct), /That was the last letter: 28 different subsequences, 27 without the empty one\./);
  assert.deepEqual(await meters(distinct), ['5', '28', '2']);
  await distinct.getByRole('button', { name: 'aab', exact: true }).click();
  assert.match(await finish(page, distinct), /6 different subsequences, 5 without the empty one\./);
  await distinct.getByRole('button', { name: 'aaaaa', exact: true }).click();
  assert.match(await finish(page, distinct), /6 different subsequences, 5 without the empty one\./);
  assert.equal(await distinct.locator('.rs__chip').count(), 6, 'one for each length from 0 to 5');
  await context.close();
});

test('lecture 28: the queens search on a board of 4 tries a square, places a queen, skips an attacked square, and finds 2 solutions in 17 calls; the boards of 5 and 6 have 10 and 4 in 54 and 153', async () => {
  const { context, page } = await open();
  const meters = (figure) => figure.locator('.ar__meter .ar__n').allInnerTexts();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const queens = await piece(page, 'queens-search');
  assert.match(await caption(queens), /An empty 4 by 4 board\. The search puts one queen in each row, from the top/);
  assert.equal(await queens.locator('.qb__cell').count(), 16);
  await next(queens);
  assert.match(await caption(queens), /Row 1, column 1: no queen shares its column or a diagonal, so the square is safe\./);
  assert.equal(await queens.locator('.qb__cell.is-try').count(), 1);
  await next(queens);
  assert.match(await caption(queens), /A queen goes on row 1, column 1\. On to row 2\./);
  assert.equal(await queens.locator('.qb__cell.is-queen').count(), 1);
  await next(queens);
  assert.match(await caption(queens), /Row 2, column 1: the queen in row 1, column 1 is on the same column, so this square is skipped\./);
  assert.equal(await queens.locator('.qb__cell.is-clash').count(), 1);
  assert.equal(await queens.locator('.qb__cell.is-attacker').count(), 1, 'the queen that attacks it is marked');
  await next(queens);
  assert.match(await caption(queens), /Row 2, column 2: the queen in row 1, column 1 is on a diagonal, so this square is skipped\./);
  assert.match(await finish(page, queens), /The search is over: 2 solutions, found in 17 calls\./);
  assert.deepEqual(await meters(queens), ['17', '0', '2']);
  await queens.getByRole('button', { name: '5 × 5', exact: true }).click();
  assert.match(await finish(page, queens), /The search is over: 10 solutions, found in 54 calls\./);
  await queens.getByRole('button', { name: '6 × 6', exact: true }).click();
  assert.equal(await queens.locator('.qb__cell').count(), 36);
  assert.match(await finish(page, queens), /The search is over: 4 solutions, found in 153 calls\./);
  await context.close();
});

test('lecture 30: inserting 15 after the 10 copies first and links second, the wrong order loses the 3 and the 4, deleting skips the 30, and reversing ends with the 40 as the head', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();
  const values = (figure) => figure.locator('.lp__node b').allInnerTexts();

  const list = await piece(page, 'list-pointers');
  assert.match(await caption(list), /The list is 5 → 10 → 20 → 30 → None\. We hold the node 10 \(cur\) and want to put 15 after it/);
  assert.deepEqual(await values(list), ['5', '10', '20', '30']);
  await next(list);
  assert.deepEqual(await values(list), ['5', '10', '20', '30', '15'], 'the new node is made, and nothing points at it yet');
  assert.equal(await list.locator('.lp__node.is-lost').count(), 1);
  await next(list);
  assert.match(await caption(list), /new\.next = cur\.next: the new node points at what cur points at, the 20\./);
  await next(list);
  assert.match(await caption(list), /cur\.next = new: now the 10 points at the new node 15\./);
  assert.deepEqual(await values(list), ['5', '10', '15', '20', '30']);
  assert.equal(await list.locator('.lp__node.is-lost').count(), 0);

  await list.getByRole('button', { name: 'Insert, wrong order', exact: true }).click();
  for (let i = 0; i < 2; i += 1) await next(list);
  assert.match(await caption(list), /cur\.next = new, done first: the 2 now points at the 99, and the only pointer to the rest of the list has been overwritten\./);
  assert.deepEqual(await values(list), ['1', '2', '99', '3', '4']);
  assert.equal(await list.locator('.lp__node.is-lost').count(), 2, 'the 3 and the 4 are lost');
  await next(list);
  assert.match(await caption(list), /the 99 points at itself/);
  assert.match(await list.locator('.lp__node').nth(2).innerText(), /next: itself/);

  await list.getByRole('button', { name: 'Delete after', exact: true }).click();
  await next(list);
  assert.match(await caption(list), /cur\.next = cur\.next\.next: the 20 now points at the 40\. Nothing points at the 30 any more/);
  assert.deepEqual(await values(list), ['10', '20', '40', '30']);
  assert.equal(await list.locator('.lp__node.is-lost').count(), 1);

  await list.getByRole('button', { name: 'Reverse', exact: true }).click();
  assert.match(await finish(page, list), /Current is None, so the loop ends\. The head is the old last node, the 40, and every link has been turned round\./);
  assert.match(await list.locator('.lp__node', { hasText: 'head' }).innerText(), /40/);
  assert.deepEqual(await list.locator('.lp__node small').allInnerTexts(), ['next: None', 'next: 10', 'next: 20', 'next: 30']);
  await context.close();
});

test('lecture 31: the two pointers work out the lower end first and meet on the tallest bar (4 in all), and the swaps send 3, 4, -1, 1 home to [1, -1, 3, 4] with the answer 2', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const rain = await piece(page, 'rain-pointers');
  const bars = rain.locator('.ar').nth(0);
  const water = rain.locator('.ar').nth(1);
  assert.match(await caption(rain), /Two pointers, lo at the first bar and hi at the last/);
  assert.deepEqual(await bars.locator('.ar__v').allInnerTexts(), ['1', '0', '2', '0', '3', '0', '1', '0']);
  assert.deepEqual(await water.locator('.ar__v').allInnerTexts(), Array(8).fill('·'));
  await next(rain);
  assert.match(await caption(rain), /Bar 7, height 0, is the lower end \(the other end is 1\)\. The tallest seen from the right is 0/);
  assert.deepEqual((await bars.locator('.ar__ptr').allInnerTexts()).map((t, i) => (t ? `${i}:${t}` : '')).filter(Boolean), ['0:lo', '6:hi']);
  for (let i = 0; i < 2; i += 1) await next(rain);
  assert.match(await caption(rain), /Bar 1, height 0, is the lower end .*: 1 − 0 = 1\. 1 in all so far/);
  assert.match(await finish(page, rain), /The pointers meet on bar 4, height 3: a tallest bar of the whole row, which holds nothing\. 4 units in all/);
  assert.deepEqual(await water.locator('.ar__v').allInnerTexts(), ['0', '1', '0', '2', '0', '1', '0', '0']);
  assert.equal(await rain.locator('.ar__n').nth(2).innerText(), '4');
  await rain.getByRole('button', { name: 'A deep valley', exact: true }).click();
  await finish(page, rain);
  assert.deepEqual(await water.locator('.ar__v').allInnerTexts(), ['0', '2', '3', '2', '0']);
  assert.equal(await rain.locator('.ar__n').nth(2).innerText(), '7', 'the right end is lower every time: the right pointer walks all the way in');

  const missing = await piece(page, 'first-missing');
  const cells = missing.locator('.ar').nth(0);
  assert.match(await caption(missing), /The list has 4 items, so the answer is at most 5 and only the values 1 to 4 matter/);
  assert.deepEqual(await cells.locator('.ar__v').allInnerTexts(), ['3', '4', '-1', '1']);
  await next(missing);
  assert.match(await caption(missing), /Index 0 holds 3, which belongs at index 2: swap them\. The 3 is home for good, and index 0 now holds -1, which does not need moving\./);
  assert.deepEqual(await cells.locator('.ar__v').allInnerTexts(), ['-1', '4', '3', '1']);
  await next(missing);
  assert.match(await caption(missing), /index 1 now holds 1, which is not home either, so look at it again/);
  assert.match(await finish(page, missing), /The first cell that does not hold its own number is index 1, so 2 is the first missing positive\./);
  assert.deepEqual(await cells.locator('.ar__v').allInnerTexts(), ['1', '-1', '3', '4']);
  assert.equal(await cells.locator('.ar__cell.is-hit').count(), 3, 'the 1, the 3 and the 4 are home');
  assert.equal(await missing.locator('.ar__n').innerText(), '2');
  await missing.getByRole('button', { name: 'Repeats', exact: true }).click();
  assert.match(await finish(page, missing), /is the first missing positive/);
  assert.equal(await missing.locator('.ar__n').innerText(), '3', 'the repeats stay where they are and the loop ends');
  await context.close();
});

test('lecture 32: taking 3 items from the ends of [5, -2, 3, 1, 2] moves one item at a time, 6, 5, 8, 6, and the best is 8 with one from the front', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const pick = await piece(page, 'pick-sides');
  const cells = pick.locator('.ar').nth(0);
  assert.match(await caption(pick), /Take exactly 3 items from the two ends\. Start with all 3 from the front \(the solid cells\): the total is 6\./);
  assert.deepEqual(await cells.locator('.ar__v').allInnerTexts(), ['5', '-2', '3', '1', '2']);
  assert.equal(await cells.locator('.ar__cell.is-hit').count(), 3, 'the first three are taken');
  await next(pick);
  assert.match(await caption(pick), /1 from the back now: let go of the 3 at index 2 and take the 2 at index 4\. The total changes by 2 minus 3, which is -1, and is now 5\. The best so far stays 6\./);
  assert.equal(await pick.locator('.ar__n').nth(0).innerText(), '5');
  await next(pick);
  assert.match(await caption(pick), /2 from the back now: let go of the -2 at index 1 and take the 1 at index 3\. The total changes by 1 minus -2, which is 3, and is now 8\. A new best: 8\./);
  assert.match(await finish(page, pick), /Every split has been seen\. The best total is 8, with 1 from the front and 2 from the back\./);
  assert.equal(await pick.locator('.ar__n').nth(1).innerText(), '8');
  await pick.getByRole('button', { name: 'All from one side', exact: true }).click();
  assert.match(await finish(page, pick), /The best total is 9, with 0 from the front and 2 from the back\./);
  await context.close();
});

test('lecture 33: the rectangle of rows 1 to 2 and columns 1 to 2 is built from four blocks, 54 - 6 - 15 + 1 = 34, and a rectangle at the edge has nothing to take away', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const rect = await piece(page, 'rect-sums');
  const running = () => rect.locator('.ar__n').nth(1).innerText();
  assert.match(await caption(rect), /The rectangle is rows 1 to 2 and columns 1 to 2 \(counted from 0\)/);
  await next(rect);
  assert.match(await caption(rect), /Add the whole block from the top-left corner down to the rectangle's bottom-right corner: 3 rows by 3 columns\. It sums to 54\./);
  assert.equal(await running(), '54');
  assert.equal(await rect.locator('.mx__cell.is-hit').count(), 4, 'the rectangle is solid');
  assert.equal(await rect.locator('.mx__cell.is-range').count(), 5, 'the rest of the block is shaded');
  await next(rect);
  assert.match(await caption(rect), /Take away the block above the rectangle: 1 row by 3 columns, summing to 6\./);
  assert.equal(await running(), '48');
  await next(rect);
  assert.match(await caption(rect), /Take away the block to the left of the rectangle: 3 rows by 1 column, summing to 15\./);
  assert.equal(await running(), '33');
  await next(rect);
  assert.match(await caption(rect), /put it back, 1 row by 1 column, summing to 1\. The sum of the rectangle is 34\./);
  assert.equal(await running(), '34');

  await rect.getByRole('button', { name: 'Bottom-left corner', exact: true }).click();
  assert.match(await finish(page, rect), /share no corner here, so there is nothing to put back\. The sum of the rectangle is 46\./);
  assert.equal(await running(), '46');
  await rect.getByRole('button', { name: 'Two columns', exact: true }).click();
  await next(rect);
  await next(rect);
  assert.match(await caption(rect), /there is none, because the rectangle starts at the top row\. Nothing to take away\./);
  assert.match(await finish(page, rect), /The sum of the rectangle is 68\./);
  await context.close();
});

test('lecture 34: the pairs of 1 to 6 with a sum divisible by 3 grow 0, 1, 1, 2, 4, 5, and a remainder that pairs with itself looks before it is counted', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const pairs = await piece(page, 'pair-remainders');
  const total = () => pairs.locator('.ar__n').innerText();
  const counts = pairs.locator('.ar').nth(1);
  assert.match(await caption(pairs), /A pair adds up to a multiple of 3 exactly when the two remainders add up to 0 or 3\./);
  assert.deepEqual(await pairs.locator('.ar').nth(0).locator('.ar__v').allInnerTexts(), ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(await counts.locator('.ar__v').allInnerTexts(), ['0', '0', '0']);
  await next(pairs);
  assert.match(await caption(pairs), /1 leaves the remainder 1, so it needs an earlier item with the remainder 2\. There is none yet\./);
  await next(pairs);
  assert.match(await caption(pairs), /2 leaves the remainder 2, so it needs an earlier item with the remainder 1\. There is 1, so one pair is added: 1 in all\./);
  assert.equal(await total(), '1');
  await next(pairs);
  assert.match(await caption(pairs), /3 leaves the remainder 0, so it needs an earlier item with the remainder 0 \(the same one: a multiple of 3 pairs with another multiple\)\. There is none yet\./);
  assert.deepEqual(await counts.locator('.ar__v').allInnerTexts(), ['1', '1', '1']);
  assert.match(await finish(page, pairs), /One pass over 6 items found 5 pairs; trying every pair would make 15 comparisons\./);
  assert.equal(await total(), '5');
  assert.deepEqual(await counts.locator('.ar__v').allInnerTexts(), ['2', '2', '2']);
  await pairs.getByRole('button', { name: 'Remainder 0', exact: true }).click();
  assert.match(await finish(page, pairs), /found 10 pairs/);
  await pairs.getByRole('button', { name: 'Half of M pairs with itself', exact: true }).click();
  assert.match(await finish(page, pairs), /found 7 pairs/);
  assert.deepEqual(await counts.locator('.ar__v').allInnerTexts(), ['0', '1', '4', '1']);
  await context.close();
});

test('lecture 35: deleting one of 24, 36, 12, 18 leaves 6, 6, 6, 12 from the prefix and suffix rows, and the best is kept', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const del = await piece(page, 'gcd-without-one');
  const rows = del.locator('.ar');
  const meters = del.locator('.ar__n');
  assert.deepEqual(await rows.nth(0).locator('.ar__v').allInnerTexts(), ['24', '36', '12', '18']);
  assert.deepEqual(await rows.nth(1).locator('.ar__v').allInnerTexts(), ['0', '24', '12', '12', '6'], 'the gcd of the items before each place');
  assert.deepEqual(await rows.nth(2).locator('.ar__v').allInnerTexts(), ['6', '6', '6', '18', '0'], 'the gcd of the items from each place on');
  assert.match(await caption(del), /To leave the biggest gcd after deleting one item/);
  assert.deepEqual(await meters.allInnerTexts(), ['–', '–']);
  await next(del);
  assert.match(await caption(del), /Delete 24 \(index 0\): what is left is the part before it, with gcd 0, and the part after it, with gcd 6\. gcd\(0, 6\) = 6 \(a part with no items has gcd 0, and gcd\(0, x\) = x\)\. That is the best so far\./);
  assert.deepEqual(await meters.allInnerTexts(), ['6', '6']);
  await next(del);
  assert.match(await caption(del), /Delete 36 \(index 1\): .*gcd\(24, 6\) = 6\. The best stays 6\./);
  assert.match(await finish(page, del), /Delete 18 \(index 3\): .*gcd\(12, 0\) = 12.* That is the best so far\. Deleting 18 \(index 3\) leaves gcd 12\. Two passes built the rows, then every deletion cost one gcd, instead of a pass over the other 3 items each time\./);
  assert.deepEqual(await meters.allInnerTexts(), ['12', '12']);
  await del.getByRole('button', { name: 'The odd one is first', exact: true }).click();
  assert.deepEqual(await rows.nth(1).locator('.ar__v').allInnerTexts(), ['0', '7', '1', '1', '1', '1']);
  assert.match(await finish(page, del), /Deleting 7 \(index 0\) leaves gcd 6\./);
  await del.getByRole('button', { name: 'All equal', exact: true }).click();
  assert.match(await finish(page, del), /Deleting 6 \(index 0\) leaves gcd 6\./, 'the first of equal winners is kept');
  await context.close();
});

test('lecture 36: the sieve up to 30 crosses out from p times p and leaves the ten primes, and 60 is factorized in four reads of the table', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const sieve = await piece(page, 'sieve');
  assert.equal(await sieve.locator('.mx__cell').count(), 30);
  assert.match(await caption(sieve), /Write the numbers from 2 to 30/);
  assert.equal(await sieve.locator('.ar__n').innerText(), '0');
  await next(sieve);
  assert.match(await caption(sieve), /2 is not crossed out, so it is a prime\. Its multiples from 2 × 2 = 4 on: 4, 6, 8, 10, 12, 14, …, 30 are crossed out now\./);
  assert.equal(await sieve.locator('.ar__n').innerText(), '14');
  await next(sieve);
  assert.match(await caption(sieve), /3 is not crossed out.* 9, 15, 21, 27 are crossed out now, and 12, 18, 24, 30 were already crossed out by a smaller prime\./);
  assert.match(await finish(page, sieve), /The next number to try, 6, has 6 × 6 = 36, more than 30.* The 10 numbers still standing are the primes, found with 24 crossings\./);
  assert.deepEqual(await sieve.locator('.mx__cell.is-range .ar__v').allInnerTexts(), ['2', '3', '5', '7', '11', '13', '17', '19', '23', '29']);
  await sieve.getByRole('button', { name: '100', exact: true }).click();
  assert.match(await finish(page, sieve), /The 25 numbers still standing are the primes, found with 104 crossings\./);

  const spf = await piece(page, 'spf-factor');
  assert.equal(await spf.locator('.mx__cell').count(), 100);
  assert.deepEqual((await spf.locator('.mx__cell .ar__v').allInnerTexts()).slice(0, 12), ['–', '–', '2', '3', '2', '5', '2', '7', '2', '3', '2', '11']);
  assert.match(await caption(spf), /Factorize 60 by reading its smallest prime factor/);
  await next(spf);
  assert.match(await caption(spf), /smallest prime factor of 60 is 2, and 60 ÷ 2 = 30\. Read 30 next\./);
  assert.deepEqual(await spf.locator('.ar__n').allInnerTexts(), ['30', '2']);
  assert.match(await finish(page, spf), /60 = 2 × 2 × 3 × 5: 4 divisions\. With the exponents, \(2 \+ 1\) × \(1 \+ 1\) × \(1 \+ 1\) = 12 divisors\./);
  await spf.getByRole('button', { name: '97', exact: true }).click();
  assert.match(await finish(page, spf), /97 = 97: 1 division\. With the exponents, \(1 \+ 1\) = 2 divisors: a prime has 2\./);
  await context.close();
});

test('lecture 37: the row of C(6, 3) grows 1 0 0 0, 1 1 0 0, ... 1 6 15 20 from the right, and the rank of view is 15 from two blocks of smaller letters', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const row = await piece(page, 'pascal-row');
  const cells = () => row.locator('.ar__v').allInnerTexts();
  assert.deepEqual(await cells(), ['1', '0', '0', '0']);
  assert.match(await caption(row), /C\(6, 3\): choose 3 of 6 items/);
  await next(row);
  assert.match(await caption(row), /Item 1: cell 1 adds the cell on its left to its own value\. The row is now 1, 1, 0, 0\./);
  await next(row);
  assert.match(await caption(row), /Item 2: cells 2, 1 each add the cell on their left to their own value\. The row is now 1, 2, 1, 0\./);
  assert.match(await finish(page, row), /C\(6, 3\) = 20, from 4 numbers of memory and about 18 additions\./);
  assert.deepEqual(await cells(), ['1', '6', '15', '20']);
  await row.getByRole('button', { name: 'C(10, 3) mod 7', exact: true }).click();
  assert.match(await finish(page, row), /C\(10, 3\) mod 7 = 1,/);

  const rank = await piece(page, 'perm-rank');
  assert.deepEqual(await rank.locator('.ar__v').allInnerTexts(), ['v', 'i', 'e', 'w']);
  assert.match(await caption(rank), /List the 4! permutations of view in dictionary order/);
  await next(rank);
  assert.match(await caption(rank), /At position 0 the letter is v\. 2 letters after it are smaller \(i, e\)\. Each could stand here instead, and the other 3 letters could then be in any order: 3! = 6 ways\. So 2 × 6 = 12 permutations come first\. The rank is now 13\./);
  assert.equal(await rank.locator('.ar__n').innerText(), '13');
  assert.match(await finish(page, rank), /view stands at place 15 in dictionary order/);
  assert.equal(await rank.locator('.ar__n').innerText(), '15');
  await rank.getByRole('button', { name: 'acb', exact: true }).click();
  assert.match(await finish(page, rank), /acb stands at place 2 in dictionary order/);
  await context.close();
});

test('lecture 38: 11 + 6 takes four rounds of XOR and carry, and the bits that differ over [1, 3, 5] are 0, 4, 4 by position', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const add = await piece(page, 'carry-add');
  const bits = () => add.locator('.mx__cell .ar__v').allInnerTexts();
  assert.equal((await bits()).length, 16);
  assert.deepEqual((await bits()).slice(0, 8), ['0', '0', '0', '0', '1', '0', '1', '1'], '11 in eight bits');
  assert.deepEqual((await bits()).slice(8), ['0', '0', '0', '0', '0', '1', '1', '0'], '6 in eight bits');
  assert.match(await caption(add), /Add 11 and 6 without \+\./);
  await next(add);
  assert.match(await caption(add), /Round 1: 11 \^ 6 = 13 \(the carries forgotten\), and 11 & 6 = 2, moved one place left, is 4\. The pair is now \(13, 4\)\./);
  assert.deepEqual((await bits()).slice(0, 8), ['0', '0', '0', '0', '1', '1', '0', '1'], '13');
  assert.match(await finish(page, add), /The carry is 0, so the sum is 17: 11 \+ 6 = 17, after 4 rounds\./);
  await add.getByRole('button', { name: '7 + 1', exact: true }).click();
  assert.match(await finish(page, add), /7 \+ 1 = 8, after 4 rounds\./);

  const columns = await piece(page, 'bit-columns');
  assert.equal(await columns.locator('.mx__cell').count(), 12);
  assert.match(await caption(columns), /Take 3 numbers\./);
  await next(columns);
  assert.match(await caption(columns), /Bit 0: 3 numbers have a 1 and 0 have a 0\. Each 1 pairs with each 0, in both orders: 2 × 3 × 0 = 0\. The total is 0\./);
  await next(columns);
  assert.match(await caption(columns), /Bit 1: 1 number has a 1 and 2 have a 0\. Each 1 pairs with each 0, in both orders: 2 × 1 × 2 = 4\. The total is 4\./);
  assert.match(await finish(page, columns), /the numbers differ in 8 places over all ordered pairs/);
  assert.deepEqual(await columns.locator('.ar__n').allInnerTexts(), ['0', '3', '0', '8']);
  await columns.getByRole('button', { name: '[8, 1, 2, 15]', exact: true }).click();
  assert.match(await finish(page, columns), /differ in 30 places/);
  await context.close();
});

test('lecture 39: the 1 bits of 0 to 6 are 3, 3, 3, 0 by bit position (9 in all), and 53 divided by 5 sets the answer bits 3 and 1', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const cycles = await piece(page, 'bit-cycles');
  assert.equal(await cycles.locator('.mx__cell').count(), 28, 'the numbers 0 to 6, four bit positions each');
  assert.match(await caption(cycles), /Count the 1 bits of all the numbers from 0 to 6/);
  await next(cycles);
  assert.match(await caption(cycles), /Bit 0 repeats every 2 numbers: 1 zero, then 1 one\. Among the 7 numbers there are 3 full cycles, 3 ones in all, and 1 number left over, 0 of them past the zeros\. That is 3 ones\. In all so far: 3\./);
  await next(cycles);
  assert.match(await caption(cycles), /Bit 1 repeats every 4 numbers: 2 zeros, then 2 ones\. Among the 7 numbers there is 1 full cycle, 2 ones in all, and 3 numbers left over, 1 of them past the zeros\. That is 3 ones\. In all so far: 6\./);
  assert.match(await finish(page, cycles), /The columns add up to 9 ones in all/);
  assert.deepEqual(await cycles.locator('.ar__n').allInnerTexts(), ['0', '9']);
  await cycles.getByRole('button', { name: 'A = 13', exact: true }).click();
  assert.match(await finish(page, cycles), /add up to 25 ones in all/);

  const division = await piece(page, 'long-division');
  assert.equal(await division.locator('.mx__cell').count(), 4);
  assert.match(await caption(division), /Divide 53 by 5 without × or ÷\./);
  await next(division);
  assert.match(await caption(division), /k = 3: the piece is 5 × 2\^3 = 40\. It fits in 53: take it away, 13 is left, and bit 3 of the answer is 1\./);
  await next(division);
  assert.match(await caption(division), /k = 2: the piece is 5 × 2\^2 = 20\. It is more than 13, so it does not fit: bit 2 of the answer is 0\./);
  assert.match(await finish(page, division), /the answer is 10, and 3 is left over: 53 = 5 × 10 \+ 3\./);
  assert.deepEqual(await division.locator('.mx__cell .ar__v').allInnerTexts(), ['1', '0', '1', '0']);
  await division.getByRole('button', { name: '100 ÷ 7', exact: true }).click();
  assert.match(await finish(page, division), /the answer is 14, and 2 is left over/);
  await context.close();
});

test('lecture 40: F(13) by doubling goes down 13, 6, 3, 1, 0 and back up through the pairs to (233, 377)', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const doubling = await piece(page, 'fib-doubling');
  const rows = () => doubling.locator('.fd__row').allInnerTexts();
  assert.deepEqual((await rows()).map((r) => r.split('\n')[0]), ['n = 10', 'n = 5', 'n = 2', 'n = 1', 'n = 0']);
  assert.match(await caption(doubling), /Find F\(10\) by halving n\./);
  await next(doubling);
  assert.match(await caption(doubling), /n = 0: nothing is left to halve\. The pair is \(F\(0\), F\(1\)\) = \(0, 1\)\./);
  await next(doubling);
  assert.match(await caption(doubling), /n = 1: the pair for 0 is \(0, 1\), so F\(0\) = 0 × \(2 × 1 − 0\) = 0 and F\(1\) = 0² \+ 1² = 1\. 1 is odd, 1 = 2 × 0 \+ 1, so the pair for 1 is \(1, 0 \+ 1\) = \(1, 1\)\./);
  assert.match(await finish(page, doubling), /F\(10\) = 55, after 5 calls/);
  assert.deepEqual((await rows()).map((r) => r.split('\n')[1]), ['(55, 89)', '(5, 8)', '(1, 2)', '(1, 1)', '(0, 1)']);
  await doubling.getByRole('button', { name: 'F(13)', exact: true }).click();
  assert.match(await finish(page, doubling), /F\(13\) = 233, after 5 calls/);
  assert.equal(await doubling.locator('.ar__n').innerText(), '(233, 377)');
  await context.close();
});

test('lecture 41: the Gray code of 3 bits is i ^ (i >> 1), 0, 1, 3, 2, 6, 7, 5, 4, with the bit that changes given by the zeros at the end of i', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const gray = await piece(page, 'gray-xor');
  assert.equal(await gray.locator('.mx__cell').count(), 9, 'three rows of three bits');
  assert.match(await caption(gray), /The Gray code of 3 bits, for i from 0 to 7/);
  await next(gray);
  assert.match(await caption(gray), /i = 0: 0 \^ 0 = 0\. The first code is 0\./);
  await next(gray);
  assert.match(await caption(gray), /i = 001, shifted right 000, XOR 001 = 1\. The code before it was 000: only bit 0 changed, and 0 is the number of zeros at the end of 1 in binary\./);
  await next(gray);
  assert.match(await caption(gray), /i = 010, shifted right 001, XOR 011 = 3\. The code before it was 001: only bit 1 changed, and 1 is the number of zeros at the end of 2 in binary\./);
  assert.deepEqual(await gray.locator('.mx__cell .ar__v').allInnerTexts(), ['0', '1', '0', '0', '0', '1', '0', '1', '1']);
  assert.match(await finish(page, gray), /All 8 codes are different/);
  assert.deepEqual(await gray.locator('.ar__n').allInnerTexts(), ['4', '0']);
  await gray.getByRole('button', { name: '4 bits', exact: true }).click();
  assert.match(await finish(page, gray), /All 16 codes are different/);
  await context.close();
});

test('lecture 42: two sorted runs of four merge in 7 comparisons, taking turns is the worst case, and one run entirely before the other needs only 4', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();
  const cells = (figure) => figure.locator('.ar__v').allInnerTexts();

  const merge = await piece(page, 'merge-runs');
  assert.match(await caption(merge), /Two sorted runs, 4 and 4 values\./);
  assert.deepEqual(await cells(merge), ['2', '5', '8', '11', '1', '4', '6', '12', '·', '·', '·', '·', '·', '·', '·', '·'], 'the merged list starts empty');
  await next(merge);
  assert.match(await caption(merge), /Compare 2 \(front of A\) with 1 \(front of B\): 1 is smaller, so it goes next, and B moves on\./);
  assert.deepEqual((await cells(merge)).slice(8), ['1', '·', '·', '·', '·', '·', '·', '·']);
  await next(merge);
  assert.match(await caption(merge), /Compare 2 \(front of A\) with 4 \(front of B\): 2 is smaller, so it goes next, and A moves on\./);
  assert.match(await finish(page, merge), /Merged: 8 values in 7 comparisons\./);
  assert.deepEqual((await cells(merge)).slice(8), ['1', '2', '4', '5', '6', '8', '11', '12']);
  assert.deepEqual(await merge.locator('.ar__n').allInnerTexts(), ['7', '8']);
  await merge.getByRole('button', { name: 'A all before B' }).click();
  assert.match(await finish(page, merge), /Run A is used up, so 8 comes across from run B with no comparison/);
  assert.match(await caption(merge), /Merged: 8 values in 4 comparisons\./, 'the whole of B is copied: 4 comparisons for 8 values');
  await merge.getByRole('button', { name: 'Taking turns' }).click();
  assert.match(await finish(page, merge), /Merged: 8 values in 7 comparisons\./, 'values that take turns need n - 1');
  await merge.getByRole('button', { name: 'Unequal runs' }).click();
  assert.equal((await cells(merge)).length, 14, 'two values, five values and a merged list of seven');
  assert.match(await finish(page, merge), /Merged: 7 values in 6 comparisons\./);
  await merge.getByRole('button', { name: 'Repeated values' }).click();
  await next(merge);
  await next(merge);
  assert.match(await caption(merge), /Compare 4 \(front of A\) with 4 \(front of B\): equal, so the one from run A goes first\. Equal values keep the order they had\./);
  await context.close();
});

test('lecture 43: merging [2, 5, 8, 11] with [1, 4, 6, 12] counts 4 + 3 + 2 = 9 pairs at 3 steps, B all before A counts 4 x 4 = 16, and equal values are no pair', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const count = await piece(page, 'merge-count');
  assert.match(await caption(count), /Two sorted runs, 4 and 4 values\. A pair is a value of A that is bigger than a value of B\./);
  await next(count);
  assert.match(await caption(count), /Compare 2 \(front of A\) with 1 \(front of B\): 1 is smaller, so it goes next\. 2 and every value after it in A is bigger than 1, because A is sorted: 4 pairs at once\./);
  assert.deepEqual(await count.locator('.ar__n').allInnerTexts(), ['4', '1']);
  await next(count);
  assert.match(await caption(count), /Compare 2 \(front of A\) with 4 \(front of B\): 2 is smaller, so it goes next\. It is not bigger than anything in B that is left, so nothing is counted\./);
  assert.deepEqual(await count.locator('.ar__n').allInnerTexts(), ['4', '2']);
  await next(count);
  assert.match(await caption(count), /5 and every value after it in A is bigger than 4, because A is sorted: 3 pairs at once\./);
  assert.match(await finish(page, count), /The merge counted 9 pairs with 7 comparisons\. Looking at every pair of A and B would take 16 looks/);
  assert.deepEqual(await count.locator('.ar__n').allInnerTexts(), ['9', '7']);
  await count.getByRole('button', { name: 'B all before A' }).click();
  assert.match(await finish(page, count), /The merge counted 16 pairs with 4 comparisons\./, 'every value of A is bigger than every value of B');
  await count.getByRole('button', { name: 'A all before B' }).click();
  assert.match(await finish(page, count), /The merge counted 0 pairs with 4 comparisons\./);
  await count.getByRole('button', { name: 'Repeated values' }).click();
  await next(count);
  assert.match(await caption(count), /Compare 2 \(front of A\) with 4 \(front of B\): 2 is smaller/);
  await next(count);
  await next(count);
  assert.match(await caption(count), /Compare 4 \(front of A\) with 4 \(front of B\): equal, so the one from A goes first, and equal values are no pair\. Nothing is counted\./);
  assert.match(await finish(page, count), /The merge counted 3 pairs with 7 comparisons\./, 'only 7 is bigger than 4, 4 and 5');
  await context.close();
});

test('lecture 44: partitioning [5, 2, 8, 1, 9, 3, 7, 4] around 4 puts 3 values before it, a sorted list with the last item as pivot leaves one side empty, and the middle item splits it in half', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();
  const cells = (figure) => figure.locator('.ar__v').allInnerTexts();

  const part = await piece(page, 'partition-pivot');
  assert.match(await caption(part), /8 values\. The pivot is the last item, 4 \(at place 7\)\./);
  assert.deepEqual(await cells(part), ['5', '2', '8', '1', '9', '3', '7', '4']);
  await next(part);
  assert.match(await caption(part), /Look at 5: it is not smaller than the pivot 4, so it stays\. i stays too\./);
  await next(part);
  assert.match(await caption(part), /Look at 2: it is smaller than the pivot 4, so swap it to place 0, the front of the part that is not smaller, and i moves on\./);
  assert.deepEqual((await cells(part)).slice(0, 2), ['2', '5'], 'the 2 and the 5 changed places');
  assert.match(await finish(page, part), /Swap the pivot 4 into place 3: it is where it will be in the sorted list\. 3 values on the left and 4 on the right/);
  assert.deepEqual(await cells(part), ['2', '1', '3', '4', '9', '8', '7', '5']);
  assert.deepEqual(await part.locator('.ar__n').allInnerTexts(), ['7', '3', '4']);
  await part.getByRole('button', { name: 'Already sorted' }).click();
  assert.match(await finish(page, part), /One side is empty and the other holds 7 values/);
  assert.deepEqual(await part.locator('.ar__n').allInnerTexts(), ['7', '7', '0'], 'the biggest item as pivot: 7 on the left, none on the right');
  await part.getByRole('button', { name: 'Middle item' }).click();
  await next(part);
  assert.match(await caption(part), /Swap the pivot 4 with the last item, so that it is out of the way\./, 'a pivot that is not the last item is moved there first');
  assert.match(await finish(page, part), /3 values on the left and 4 on the right/, 'the middle item splits a sorted list in half');
  await part.getByRole('button', { name: 'All equal' }).click();
  assert.match(await finish(page, part), /One side is empty and the other holds 7 values/, 'no value is smaller than an equal pivot, whichever one it is');
  assert.deepEqual(await part.locator('.ar__n').allInnerTexts(), ['7', '0', '7']);
  await context.close();
});

test('lecture 45: 23 is found in three looks (places 4, 7 and 5), the first place not smaller and the first place bigger are found by the same halving, and the single item of sorted pairs in three looks', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();
  const cells = (figure) => figure.locator('.ar__v').allInnerTexts();

  const half = await piece(page, 'binary-halving');
  assert.match(await caption(half), /10 items, sorted\. Is 23 in the list\?/);
  assert.deepEqual(await cells(half), ['2', '5', '8', '12', '16', '23', '38', '56', '72', '91']);
  await next(half);
  assert.match(await caption(half), /Look at the middle, place 4: 16 is smaller than 23, so everything up to place 4 is too small\. lo moves to 5\./);
  await next(half);
  assert.match(await caption(half), /Look at the middle, place 7: 56 is bigger than 23, so everything from place 7 on is too big\. hi moves to 6\./);
  assert.match(await finish(page, half), /23 is at place 5\. 3 looks; reading from the left takes 6\./);
  await half.getByRole('button', { name: 'First place not smaller' }).click();
  assert.match(await finish(page, half), /lo and hi meet at 5: that is the first place whose item is not smaller than 23\./);
  await half.getByRole('button', { name: 'Repeated values' }).click();
  assert.equal(await half.locator('.lec-input').inputValue(), '8', 'the target of the list is put in the box');
  assert.match(await finish(page, half), /lo and hi meet at 3: that is the first place whose item is not smaller than 8\./);
  await half.getByRole('button', { name: 'First place bigger' }).click();
  assert.match(await finish(page, half), /lo and hi meet at 6: that is the first place whose item is bigger than 8\./, 'the range of 8 is the places 3 to 5');
  await half.getByRole('button', { name: 'First place not smaller' }).click();
  await half.locator('.lec-input').fill('99');
  assert.match(await finish(page, half), /lo and hi meet at 8: that is the first place whose item is not smaller than 99 \(the end: every item is smaller\)\./);

  const pairs = await piece(page, 'single-pairs');
  assert.match(await caption(pairs), /9 items\. Pair k is the places 2k and 2k \+ 1, so the pairs 0 to 4 are still possible/);
  await next(pairs);
  assert.match(await caption(pairs), /Pair 2 is places 4 and 5: 3 and 4 differ\./);
  assert.match(await finish(page, pairs), /its first item, 2 at place 2, is the single one\. 3 looks; reading the pairs from the left takes 2\./);
  await pairs.getByRole('button', { name: 'Single at the end' }).click();
  assert.match(await finish(page, pairs), /its first item, 10 at place 8, is the single one\./);
  await context.close();
});

test('lecture 46: the square root of 50 is 7 after six looks (the first yes is 8), the 6th number divisible by 2 or 3 is 9, and the smallest item of [4, 5, 6, 7, 0, 1, 2] is at place 4', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const answer = await piece(page, 'answer-halving');
  assert.match(await caption(answer), /52 candidates for the answer, 0 to 51\. For each one: is x × x bigger than 50\?/);
  assert.equal(await answer.locator('.an__cell').count(), 52);
  await next(answer);
  assert.match(await caption(answer), /Try 25: 25 × 25 = 625\. That is bigger than 50 \(yes\), so the first yes is at 25 or before it\. hi moves to 25\./);
  await next(answer);
  await next(answer);
  assert.match(await caption(answer), /Try 6: 6 × 6 = 36\. That is not bigger than 50 \(no\), so the first yes is after 6\. lo moves to 7\./);
  assert.match(await finish(page, answer), /lo and hi meet at 8: the first candidate whose square is bigger than 50\. The square root, rounded down, is the candidate before it: 7\. 6 looks, where counting up from 0 takes 7 steps\./);
  assert.equal(await answer.locator('.an__cell.is-yes').count(), 44, 'the candidates 8 to 51 are a known yes');
  await answer.getByRole('button', { name: '6th number divisible by 2 or 3' }).click();
  assert.equal(await answer.locator('.an__cell').count(), 12, 'the candidates 1 to 12');
  assert.match(await finish(page, answer), /lo and hi meet at 9: the 6th number divisible by 2 or 3\. \d looks, where counting up from 1 takes 9 steps\./);

  const rotated = await piece(page, 'rotated-halving');
  assert.deepEqual(await rotated.locator('.ar__v').allInnerTexts(), ['4', '5', '6', '7', '0', '1', '2']);
  assert.match(await caption(rotated), /The last item is 2\. Ask of each item: is it at most 2\?/);
  await next(rotated);
  assert.match(await caption(rotated), /Look at place 3: 7 is bigger than 2 \(no\), so it is in the first run and the smallest item is after it\. lo moves to 4\./);
  assert.match(await finish(page, rotated), /lo and hi meet at place 4: the smallest item is 0\. 3 looks\. The sorted list starts there: its place k is the item at \(4 \+ k\) mod 7\./);
  await rotated.getByRole('button', { name: 'Not rotated' }).click();
  assert.match(await finish(page, rotated), /the smallest item is 1\./);
  await context.close();
});

test('lecture 47: for [12, 34, 67, 90] and 2 students the limit 146 needs 2 students and 104 needs 3, and the search ends at 113 after 7 questions', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const split = await piece(page, 'split-check');
  assert.deepEqual(await split.locator('.ar__v').allInnerTexts(), ['12', '34', '67', '90']);
  assert.match(await caption(split), /4 books, 2 students, each reading books next to each other\. Try a limit x on the pages of one student/);
  await next(split);
  assert.match(await caption(split), /Try the limit 146: the students read 113, 90 pages, so 2 students are needed\. That is at most 2 \(yes\), so 146 is enough and the answer is 146 or less\. hi moves to 146\./);
  assert.equal(await split.locator('.ar__cell.is-hit').count(), 3, 'the first student reads the first three books');
  await next(split);
  await next(split);
  assert.match(await caption(split), /Try the limit 104: the students read 46, 67, 90 pages, so 3 students are needed\. That is more than 2 \(no\), so 104 is too small\. lo moves to 105\./);
  assert.match(await finish(page, split), /lo and hi meet at 113: the smallest limit that 2 students can keep, which is the most pages any student has to read\. 7 questions, each one a single pass over the 4 books\./);
  await split.getByRole('button', { name: 'One huge book, 3 students' }).click();
  assert.match(await finish(page, split), /lo and hi meet at 100:/);
  await context.close();
});

test('lecture 48: the two ends find 3 pairs of [1, 2, 3, 4, 5, 6, 7] for 8 in 3 looks, and the walls 1 and 7 hold 8, then 49 is the most after 8 looks', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const pairs = await piece(page, 'pair-target');
  assert.deepEqual(await pairs.locator('.ar__v').allInnerTexts(), ['1', '2', '3', '4', '5', '6', '7']);
  assert.match(await caption(pairs), /7 different numbers, sorted\. Find the pairs that add up to 8\. L is at the smallest number and R at the biggest\./);
  await next(pairs);
  assert.match(await caption(pairs), /1 \+ 7 = 8, which is the target: a pair\. Count it\./);
  assert.equal(await pairs.locator('.ar__cell.is-hit').count(), 2, 'the places of the pair are marked');
  assert.match(await finish(page, pairs), /L and R have met: 3 pairs after 3 looks\. Looking at every pair takes 21\./);
  await pairs.getByRole('button', { name: 'Five odd numbers' }).click();
  assert.equal(await pairs.locator('.lec-input').inputValue(), '12', 'the target of the list is put in the box');
  await next(pairs);
  assert.match(await caption(pairs), /1 \+ 9 = 10, below 12\. 1 needs a bigger partner than 9, and 9 is the biggest number left: 1 can pair with nothing\. L moves on\./);
  assert.match(await finish(page, pairs), /2 pairs after 3 looks\. Looking at every pair takes 10\./);
  await pairs.locator('.lec-input').fill('4');
  assert.match(await finish(page, pairs), /1 pair after /, 'the target can be changed');

  const walls = await piece(page, 'water-walls');
  assert.deepEqual(await walls.locator('.ar__v').allInnerTexts(), ['1', '8', '6', '2', '5', '4', '8', '3', '7']);
  await next(walls);
  assert.match(await caption(walls), /Walls 1 and 7, 8 apart: 1 × 8 = 8 of water\. The best so far is 8\. The shorter wall \(1\) cannot do better with any wall that is left/);
  assert.match(await finish(page, walls), /The pointers have met\. The most water is 49, after 8 looks; trying every pair takes 36\./);
  await walls.getByRole('button', { name: 'Tall walls at the ends' }).click();
  assert.match(await finish(page, walls), /The most water is 16, after 4 looks; trying every pair takes 10\./);
  await context.close();
});

test('lecture 49: the table of counts writes 9 9 3 3 5 5 1 7 for the lecture list after 11 looks, and a number the list lacks writes nothing', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const tally = await piece(page, 'order-tally');
  assert.deepEqual(await tally.locator('.ar__v').allInnerTexts().then((v) => v.slice(0, 8)), ['5', '3', '9', '3', '7', '5', '1', '9']);
  assert.match(await caption(tally), /8 numbers are counted once: 5 × 2, 3 × 2, 9 × 2, 7 × 1, 1 × 1\./);
  await next(tally);
  assert.match(await caption(tally), /9 is next in the order and was counted 2 times: write it 2 times and delete it from the table\./);
  assert.match(await tally.innerText(), /Counted and not yet written: 5 × 2, 3 × 2, 7 × 1, 1 × 1\./);
  assert.match(await finish(page, tally), /All 8 numbers are written after 11 looks/);
  assert.deepEqual((await tally.locator('.ar__v').allInnerTexts()).slice(8), ['9', '9', '3', '3', '5', '5', '1', '7']);
  await tally.getByRole('button', { name: 'A number b lacks' }).click();
  await next(tally);
  await next(tally);
  assert.match(await caption(tally), /3 is next in the order, but the table does not have it: nothing is written\./);
  assert.match(await finish(page, tally), /All 5 numbers are written after 7 looks/);
  await context.close();
});

test('lecture 50: the directions from (1, 1) are counted, the opposite side is turned round, and the answer is 4 after 15 looks', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const lines = await piece(page, 'line-directions');
  assert.match(await caption(lines), /6 points\. Fix each point in turn/);
  await next(lines);
  assert.match(await caption(lines), /A new fixed point, with an empty table\. From \(1, 1\) to \(2, 2\) the step is \(1, 1\)\. The gcd is 1\./);
  assert.match(await caption(lines), /The direction \(1, 1\) has been seen 1 time, so 2 points are on that line, the fixed one included\./);
  await next(lines);
  assert.match(await caption(lines), /From \(1, 1\) to \(3, 3\) the step is \(2, 2\)\. Divide by the gcd 2: \(1, 1\)\./);
  assert.match(await lines.innerText(), /Directions from the fixed point: \(1, 1\) × 2\./);
  assert.match(await finish(page, lines), /The most points on one line is 4, after 15 looks\. Checking every pair of points against every point takes 90\./);
  await lines.getByRole('button', { name: 'The anchor in the middle' }).click();
  await next(lines);
  assert.match(await caption(lines), /From \(2, 2\) to \(0, 0\) the step is \(-2, -2\)\. Divide by the gcd 2: \(-1, -1\)\. Turn it round, so that opposite sides give one key: \(1, 1\)\./);
  await lines.getByRole('button', { name: 'A vertical line' }).click();
  await next(lines);
  assert.match(await caption(lines), /From \(2, 0\) to \(2, 2\) the step is \(0, 2\)\. Divide by the gcd 2: \(0, 1\)\./);
  assert.match(await finish(page, lines), /The most points on one line is 3,/);
  await context.close();
});

test('lecture 51: abra is found at 0 after four looks, the matched part falls back to the lps value, and the text is read in 10 looks', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const kmp = await piece(page, 'kmp-match');
  assert.match(await caption(kmp), /The text has 9 letters and the pattern 4\. The lps array of the pattern is 0 0 0 1/);
  await next(kmp);
  assert.match(await caption(kmp), /Text place 0 is a and pattern place 0 is a: they are the same\. 1 letter is matched now/);
  await next(kmp);
  await next(kmp);
  await next(kmp);
  assert.match(await caption(kmp), /The pattern is found at place 0\. Fall back to lps\[3\] = 1, so that/);
  await next(kmp);
  assert.match(await caption(kmp), /Text place 4 is c and pattern place 1 is b: different\. 1 letter was matched\. No start of the pattern is also the end of what is matched\. Keep the text place, and go on from pattern place 0/);
  assert.match(await finish(page, kmp), /after 10 looks: the pattern is at places 0, 5\. Trying every start place and comparing from the first letter takes 13\./);
  await kmp.getByRole('button', { name: 'Almost matching' }).click();
  assert.match(await finish(page, kmp), /after 14 looks: the pattern is at place 5\. Trying every start place and comparing from the first letter takes 24\./);
  await context.close();
});

test('lecture 52: the window takes letters in until nothing is missing, notes abdec, and the text is read in 8 moves', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const win = await piece(page, 'window-shrink');
  assert.match(await caption(win), /The text has 6 letters, and the window must hold 3 needed letters: a, b, c\. The window is empty/);
  assert.match(await win.innerText(), /Still needed: a × 1, b × 1, c × 1\./);
  await next(win);
  assert.match(await caption(win), /Take a in on the right \(place 0\)\. It was still needed: one less is missing\. 2 still missing\./);
  await next(win);
  assert.match(await caption(win), /Take a in on the right \(place 1\)\. It is not needed, or there is enough of it already/);
  assert.match(await finish(page, win), /after 8 moves\. The shortest window is abdec\./);
  await win.getByRole('button', { name: 'ab in xabyba' }).click();
  assert.match(await finish(page, win), /after 11 moves\. The shortest window is ab\./);
  await context.close();
});

test('lecture 53: four links are turned round, the two joins mend the list, and it reads 1, 5, 4, 3, 2, 6, 7', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const rev = await piece(page, 'reverse-range');
  assert.match(await caption(rev), /Reverse places 2 to 5, 4 nodes\. The node before the range holds 1\./);
  assert.match(await rev.innerText(), /Reading the list from the head: 1 → 2 → 3 → 4 → 5 → 6 → 7 → ∅/);
  await next(rev);
  assert.match(await caption(rev), /Flip the node 2: its next link, which pointed at 3, is turned to point at nothing\./);
  assert.match(await rev.innerText(), /Reading the list from the head: 1 → 2 → ∅/);
  await next(rev);
  assert.match(await caption(rev), /Flip the node 3: its next link, which pointed at 4, is turned to point at 2\./);
  assert.match(await finish(page, rev), /The list reads 1 → 5 → 4 → 3 → 2 → 6 → 7 after 4 links turned round, and no value was copied\./);
  await rev.getByRole('button', { name: 'The whole list' }).click();
  assert.match(await finish(page, rev), /The list reads 5 → 4 → 3 → 2 → 1 after 5 links/);
  await context.close();
});

test('lecture 54: the pointers meet on node 5, the walk ends on node 3, and a list that ends has no cycle', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const cyc = await piece(page, 'floyd-meet');
  assert.match(await caption(cyc), /Both pointers start at the head\./);
  assert.match(await cyc.innerText(), /The last node, 7, points back at node 3/);
  await next(cyc);
  assert.match(await caption(cyc), /Round 1: the slow pointer is on node 1, the fast one on node 2\./);
  assert.match(await finish(page, cyc), /After 3 walks both are on node 3: the cycle begins at node 3\./);
  await cyc.getByRole('button', { name: 'No cycle' }).click();
  assert.match(await finish(page, cyc), /The fast pointer reached the end of the list after 3 rounds: there is no cycle\./);
  await context.close();
});

test('lecture 55: c drops b, get b misses, and the cache ends with c, a; a second list of operations shows three drops', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const lru = await piece(page, 'lru-order');
  assert.match(await caption(lru), /The cache holds at most 2 entries and is empty\./);
  await next(lru);
  assert.match(await caption(lru), /Put a = 1: it is a new key\. There is room\./);
  assert.match(await finish(page, lru), /The keys, oldest first: c, a\. 2 hits, 1 miss, 1 eviction\./);
  await lru.getByRole('button', { name: 'Room for three' }).click();
  assert.match(await finish(page, lru), /The keys, oldest first: d, b, e\. 1 hit, 1 miss, 3 evictions\./);
  await context.close();
});

test('lecture 56: ([]{}) is read with a stack never deeper than 2, and ([)] stops at the ) with the [ on top', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const brackets = await piece(page, 'bracket-stack');
  assert.match(await caption(brackets), /The string is \(\[\]\{\}\)\. The stack is empty\./);
  await next(brackets);
  assert.match(await caption(brackets), /\( opens something, so push it\. It is the only bracket open\./);
  assert.match(await finish(page, brackets), /The stack was never deeper than 2\./);
  await brackets.getByRole('button', { name: 'Wrong kind' }).click();
  assert.match(await finish(page, brackets), /\) has to close the bracket on top, which is \[, and it is a different kind\./);
  await brackets.getByRole('button', { name: 'Never closed' }).click();
  assert.match(await finish(page, brackets), /\( is still open, so it is not balanced/);
  await context.close();
});

test('lecture 57: the 5 answers the waiting 4, and a descending list pops nothing and leaves every value without an answer', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const stack = await piece(page, 'monotone-stack');
  assert.match(await caption(stack), /4 values, left to right\./);
  await next(stack);
  assert.match(await caption(stack), /4 is not greater than the top, or the stack is empty/);
  await next(stack);
  assert.match(await caption(stack), /5 is greater than the top of the stack, 4: so 5 is the next greater value of 4\./);
  assert.match(await finish(page, stack), /The values are all read\. 10 is still waiting: nothing greater comes after it, so the answer is none\./);
  await stack.getByRole('button', { name: 'Going down' }).click();
  assert.match(await finish(page, stack), /9, 7, 5, 3, 1 are still waiting/);
  await context.close();
});

test('lecture 58: preorder pushes the right child first, and inorder on a right branch waits for nothing', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const walk = await piece(page, 'traversal-stack');
  assert.match(await caption(walk), /A tree of 6 nodes, read as preorder\./);
  await next(walk);
  assert.match(await caption(walk), /1 is finished: it goes into the order\. Its children 3 and 2 now wait on the stack/);
  assert.match(await finish(page, walk), /The order is 1, 2, 4, 5, 3, 6: every node was visited once, with no recursion\./);
  await walk.getByRole('button', { name: 'Postorder', exact: true }).click();
  assert.match(await finish(page, walk), /The order is 4, 5, 2, 6, 3, 1/);
  await walk.getByRole('button', { name: 'Postorder, one right branch' }).click();
  await next(walk);
  assert.match(await caption(walk), /Go down to the left: 1 waits on the stack/);
  assert.match(await finish(page, walk), /The order is 3, 2, 1/);
  await context.close();
});

test('lecture 59: the queue holds exactly one level at the start of each round, and the right view reaches into the left side', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const walk = await piece(page, 'level-queue');
  assert.match(await caption(walk), /A tree of 6 nodes\. The queue starts with the root\./);
  await next(walk);
  assert.match(await caption(walk), /Level 1 starts: the queue holds 1 node, and they are exactly this level\./);
  await next(walk);
  assert.match(await caption(walk), /Take 1 off the front\. Its children 2 and 3 go in at the back\./);
  assert.match(await finish(page, walk), /The queue is empty: 3 levels, and the nodes were taken off the queue once each\. Written: 1, 2, 3, 4, 5, 6\./);
  await walk.getByRole('button', { name: 'Zigzag' }).click();
  assert.match(await finish(page, walk), /Written: 1, 3, 2, 4, 5, 6\./);
  await walk.getByRole('button', { name: 'Right view' }).click();
  assert.match(await finish(page, walk), /Written: 1, 3, 4, 5\./);
  await context.close();
});

test('lecture 60: the fifth person wraps round to cell 0 without anyone being moved, and a full ring turns a person away', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const ring = await piece(page, 'ring-queue');
  await ring.getByRole('button', { name: 'Wrap round' }).click();
  assert.match(await caption(ring), /A queue with room for 4\. The front \(head\) is cell 0, and the next free cell \(tail\) is cell 0\./);
  for (let k = 0; k < 7; k += 1) await next(ring);
  assert.match(await caption(ring), /50 joins the back, in cell 0, which is cell 0 again: the tail went past the last cell and wrapped round\. No one is moved\./);
  assert.match(await finish(page, ring), /Served in the order they joined: 10, 20\. 4 still waiting\./);
  await ring.getByRole('button', { name: 'Full and empty' }).click();
  await next(ring); await next(ring); await next(ring); await next(ring);
  assert.match(await caption(ring), /The queue is full \(3 of 3\)\. 4 cannot join: nothing is added, and nothing is lost\./);
  await context.close();
});

test('lecture 61: a bigger number drops the smaller ones from the back, and the front leaves when the window moves on', async () => {
  const { context, page } = await open();
  const caption = (figure) => figure.locator('.lec-step__caption').innerText();
  const next = (figure) => figure.getByRole('button', { name: 'Next →' }).click();

  const deque = await piece(page, 'monotone-deque');
  assert.match(await caption(deque), /8 numbers and windows of 3\. The deque starts empty\./);
  await next(deque);
  assert.match(await caption(deque), /1 goes in at the back\. The deque now has 1 number, each smaller than the one before it\./);
  await next(deque);
  assert.match(await caption(deque), /1 is at the back of the deque, and it is not larger than 3, which has just arrived\./);
  assert.match(await finish(page, deque), /Done\. 6 maxima, after 15 moves in or out of the deque\. Looking at every number of every window takes 18\./);
  await deque.getByRole('button', { name: 'Rising numbers' }).click();
  assert.match(await finish(page, deque), /Done\. 4 maxima, after 11 moves in or out of the deque\. Looking at every number of every window takes 12\./);
  await context.close();
});

test('a replica must cover the last write and the newest successful read', async () => {
  const { context, page } = await open(390, 844);
  const figure = await piece(page, 'replica-read');
  const click = (name) => figure.getByRole('button', { name }).click();
  const status = () => figure.getByRole('status').innerText();
  await click(/Read A/);
  assert.match(await status(), /5 entries behind/);
  for (let i = 0; i < 5; i++) await click(/Replay one/);
  await click(/Read A/);
  assert.match(await status(), /served by A at 420/);
  await click(/Read B/);
  await click(/Read A/);
  assert.match(await status(), /4 entries behind/);
  for (let i = 0; i < 4; i++) await click(/Replay one/);
  assert.ok(await figure.getByRole('button', { name: /Replay one/ }).isDisabled());
  await click(/Read A/);
  assert.match(await status(), /served by A at 424/);
  await click('Reset');
  await click(/Read A/);
  assert.match(await status(), /5 entries behind/);
  await context.close();
});

test('scaling respects app outages and a shared database limit', async () => {
  const { context, page } = await open(390, 844);
  const figure = await piece(page, 'scale-out');
  const status = () => figure.getByRole('status').innerText();
  await figure.getByRole('button', { name: 'Take one server offline' }).click();
  assert.match(await status(), /750 served.*250 rejected/);
  await figure.getByRole('slider', { name: 'App servers' }).press('Home');
  assert.match(await status(), /0 served.*1000 rejected/);
  await figure.getByRole('slider', { name: 'App servers' }).press('End');
  await figure.getByRole('slider', { name: 'Requests/s' }).press('End');
  assert.match(await status(), /1250 served.*1750 rejected.*database is full/);
  await figure.getByRole('button', { name: 'Reset' }).click();
  assert.match(await status(), /1000 served.*0 rejected/);
  await context.close();
});

test('cache budget handles cold reads, restoration and a rounded threshold', async () => {
  const { context, page } = await open(390, 844);
  const figure = await piece(page, 'cache-budget');
  const status = () => figure.getByRole('status').innerText();
  const click = (name) => figure.getByRole('button', { name }).click();
  assert.match(await status(), /50 queries.*over budget.*85%/);
  await click('Set minimum hit rate');
  assert.match(await status(), /Exactly at budget/);
  await click('Bypass cache');
  assert.match(await status(), /850 queries.*over budget/);
  await click('Restore cache');
  assert.match(await status(), /Exactly at budget/);
  await figure.getByRole('slider', { name: 'Reads/s' }).press('ArrowRight');
  await click('Set minimum hit rate');
  assert.match(await status(), /7 queries.*to spare.*87%/);
  await click('Reset');
  assert.match(await status(), /50 queries.*over budget/);
  await context.close();
});

test('lecture 62: seat 5 has neighbors 4 and 6, and a new query clears the old floor', async () => {
  const { context, page } = await open();
  try {
    const figure = await piece(page, 'bst-neighbors');
    const stage = figure.locator('.lec-step__stage');
    await stage.press('End');
    assert.match(await stage.innerText(), /Floor 4 · Ceil 6/);
    await figure.getByRole('button', { name: '0', exact: true }).click();
    await stage.press('End');
    assert.match(await stage.innerText(), /Floor none · Ceil 1/);
  } finally {
    await context.close();
  }
});

test('lecture 68: the lecture example pops 1, 2, 3, 5, 8 after 7 swaps in all, and the 3 smallest of the stream take only 6 of 8 into the heap', async () => {
  const { context, page } = await open();
  try {
    const sift = await piece(page, 'heap-sift');
    assert.match(await sift.locator('.lec-step__caption').innerText(), /An empty min-heap/);
    assert.match(await finish(page, sift), /Done\. 5 values taken out, in order: 1, 2, 3, 5, 8\. 7 swaps in all\./);
    await sift.getByRole('button', { name: 'Rising numbers' }).click();
    assert.match(await finish(page, sift), /Done\. 3 values taken out, in order: 1, 2, 3\. /);

    const top = await piece(page, 'top-b-heap');
    assert.match(await top.locator('.lec-step__caption').innerText(), /8 values, and the 3 smallest are wanted/);
    assert.match(await finish(page, top), /Done\. The 3 smallest are 1, 2, 4\. Only 6 of the 8 values went into the heap/);
    await top.getByRole('button', { name: 'Rising values' }).click();
    assert.match(await finish(page, top), /Done\. The 3 smallest are 1, 2, 3\. Only 3 of the 8 values went into the heap, after 2 swaps\./);
  } finally {
    await context.close();
  }
});

test('lecture 69: the lecture stream gives the medians 5, 5, 5, 3, 5, 3 after 24 heap operations, and the lists merge to 1 1 2 3 4 4 5 6', async () => {
  const { context, page } = await open();
  try {
    const median = await piece(page, 'two-heaps');
    assert.match(await median.locator('.lec-step__caption').innerText(), /6 numbers will arrive/);
    assert.match(await finish(page, median), /Done\. The medians are 5, 5, 5, 3, 5, 3, after 24 heap operations\./);
    await median.getByRole('button', { name: 'Rising numbers' }).click();
    assert.match(await finish(page, median), /Done\. The medians are 1, 1, 2, 2, 3, 3, 4, after 29 heap operations\./);

    const merge = await piece(page, 'k-way-merge');
    assert.match(await merge.locator('.lec-step__caption').innerText(), /3 sorted lists/);
    assert.match(await finish(page, merge), /Done\. 8 numbers merged in 16 heap operations, and the heap never held more than 3\./);
    await merge.getByRole('button', { name: 'Lists side by side' }).click();
    assert.match(await finish(page, merge), /Done\. 9 numbers merged in 18 heap operations, and the heap never held more than 3\./);
  } finally {
    await context.close();
  }
});
