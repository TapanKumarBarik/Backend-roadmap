// The three pieces of Graphs 4 (lecture 82): the knight's layers, the double-ended queue and Kruskal's walk. Each answers a click with what the lecture prints. Runs
// against the built site (npm run preview) or a dev server (BASE=http://localhost:5195). The lecture is the test's own, served as a lesson page, like play.e2e.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['knight-waves', 'zero-one-deque', 'kruskal-forest'];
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

const svgText = (figure) => figure.locator('svg text').evaluateAll((els) => els.map((el) => el.textContent).join(' '));

/** Presses Next until it is disabled, and returns the caption at the last step. */
async function toTheEnd(figure) {
  const next = figure.getByRole('button', { name: /Next/ });
  for (let i = 0; i < 40 && !(await next.isDisabled()); i += 1) await next.click();
  return (await figure.locator('.lec-step__caption').innerText()).replace(/\s+/g, ' ');
}

test('knight: 8 by 8 ends at 6 jumps after 512 looks, and the 3 by 3 middle is never reached', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'knight-waves');
  await toTheEnd(figure);
  assert.match(await svgText(figure), /Reached 64 of 64\s+·\s+Looks 512/);
  await figure.getByRole('button', { name: '3 × 3' }).click();
  const caption = await toTheEnd(figure);
  assert.match(caption, /1 square can never be reached/);
  assert.match(await svgText(figure), /Reached 8 of 9/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('deque: 20 cells are taken, 11 pushed to the front and 8 to the back, and one wall is broken', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'zero-one-deque');
  const caption = await toTheEnd(figure);
  assert.match(caption, /20 cells taken, the bottom right costs 1 wall/);
  assert.match(await svgText(figure), /Taken 20 · pushed to the front 11 · to the back 8/);
  await context.close();
});

test('Kruskal: cheapest first builds four bridges for 11, dearest first pays 24', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'kruskal-forest');
  await toTheEnd(figure);
  assert.match(await svgText(figure), /Built 4 of 4 · total cost 11/);
  await figure.getByRole('button', { name: 'Dearest first' }).click();
  await toTheEnd(figure);
  assert.match(await svgText(figure), /Built 4 of 4 · total cost 24/);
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
