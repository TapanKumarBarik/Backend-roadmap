// The interactive pieces inside a lecture (lib/play): each one loads when it is about to be seen, answers a click with what the algorithm really does, and keeps the
// page whole on a phone. Runs against the built site (npm run preview). The lecture is the tests' own (one marker per piece, served as a lesson page), not a
// lecture of the SDE Program: a lecture changes whenever it is edited.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['bit-toggler', 'base-converter', 'xor-cancel', 'mod-clock', 'josephus', 'doors'];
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
