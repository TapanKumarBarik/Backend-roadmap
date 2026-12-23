// The three pieces of Graphs 2 (lecture 80): rot spreading through a crate, the cycle check with a parent, and the two-team search. Each answers a click with what the
// lecture prints. Runs against the built site (npm run preview) or a dev server (BASE=http://localhost:5193). The lecture is the test's own, served as a lesson page,
// like play.e2e.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['rot-spread', 'cycle-parent', 'two-teams'];
const LECTURE = ['# A page for the tests', '', ...NAMES.flatMap((name) => ['## ' + name, '', 'Some text before it.', '', `<!-- play: ${name} -->`, '', 'Some text after it.', ''])].join('\n');

async function open(width = 1280, height = 1000) {
  const { context, page, goto, problems } = await openFixtureLesson(browser, LECTURE, { width, height });
  await goto();
  await page.locator('.lec-play').first().waitFor({ timeout: 30000 });
  return { context, page, problems };
}

async function piece(page, name) {
  const figure = page.locator(`.lec-play[data-play="${name}"]`);
  await figure.scrollIntoViewIfNeeded();
  await page.waitForFunction((n) => document.querySelector(`.lec-play[data-play="${n}"]`)?.dataset.mounted === 'yes', name, { timeout: 15000 });
  return figure;
}

/** Presses Next until it is disabled, and returns the caption at the last step. */
async function toTheEnd(figure) {
  const next = figure.getByRole('button', { name: /Next/ });
  for (let i = 0; i < 40 && !(await next.isDisabled()); i += 1) await next.click();
  return (await figure.locator('.lec-step__caption').innerText()).replace(/\s+/g, ' ');
}

const svgText = (figure) => figure.locator('svg text').evaluateAll((els) => els.map((el) => el.textContent).join(' '));

test('rot: both rotten oranges finish in 2 minutes, the left one alone strands an orange (-1), the right one alone needs 5', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'rot-spread');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /2 rotten oranges wait in the queue and 7 fresh/);
  assert.match(await toTheEnd(figure), /The last orange rotted in minute 2, so the answer is 2/);
  assert.equal((await figure.locator('.ar__meter').nth(1).innerText()).replace(/\s+/g, ' '), 'Minutes so far 2');
  await figure.getByRole('button', { name: 'Left only' }).click();
  assert.match(await toTheEnd(figure), /1 fresh orange is left behind empty cells\. The answer is -1/);
  await figure.getByRole('button', { name: 'Right only' }).click();
  assert.match(await toTheEnd(figure), /so the answer is 5/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('cycle: four roads need all 8 entries and no cycle, adding 2-4 stops after 5 entries at the clash of 4 and 3', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'cycle-parent');
  assert.match(await toTheEnd(figure), /Every entry was read \(8\).*No cycle/);
  assert.match(await svgText(figure), /Entries read\s+8/);
  await figure.getByRole('button', { name: /Add road/ }).click();
  const caption = await toTheEnd(figure);
  assert.match(caption, /Stop 4 reads 3: already marked, and it is not 4's parent \(2\)/);
  assert.match(await svgText(figure), /Entries read\s+5/);
  await context.close();
});

test('teams: the square with a tail is split 1, 2, 1, 2, 1 after 10 entries, and road 2-4 puts stops 2 and 4 on one team', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'two-teams');
  assert.match(await toTheEnd(figure), /Every entry was read \(10\).*A, B, A, B, A/);
  await figure.getByRole('button', { name: /Add road/ }).click();
  const caption = await toTheEnd(figure);
  assert.match(caption, /Stop 2 reads 4: both are on team B/);
  assert.match(await svgText(figure), /Entries read\s+5/);
  await context.close();
});

test('the three pieces fit a phone', async () => {
  const { context, page } = await open(390, 800);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box && box.width <= 390, `${name} is ${box?.width}px wide`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no sideways scroll');
  await context.close();
});
