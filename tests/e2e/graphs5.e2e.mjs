// The three Graphs 5 pieces (lecture 83): Kruskal and Prim, the Floyd-Warshall rounds and the rolling maze. Each is clicked the way the lecture describes and must
// show the numbers the lecture prints. Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not the lecture itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['mst-compare', 'floyd-rounds', 'maze-roll'];
const LECTURE = ['# A page for the tests', '', ...NAMES.flatMap((name) => ['## ' + name, '', 'Some text before it.', '', `<!-- play: ${name} -->`, '', 'Some text after it.', ''])].join('\n');

async function open(width = 1280) {
  const { context, page, goto, problems } = await openFixtureLesson(browser, LECTURE, { width, height: 1000 });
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

const end = async (figure) => { for (let i = 0; i < 12; i += 1) { const next = figure.getByRole('button', { name: /Next/ }); if (await next.isDisabled()) return; await next.click(); } };

test('Kruskal and Prim both end at a total of 15', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'mst-compare');
  await end(figure);
  assert.match(await figure.locator('svg').getAttribute('aria-label'), /Total 15\./);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /Five cables join six towns/);
  await figure.getByRole('button', { name: 'Prim: cheapest from the tree' }).click();
  await end(figure);
  assert.match(await figure.locator('svg').getAttribute('aria-label'), /Total 15\./);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /2-5 \(3\)/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('Floyd-Warshall: after round 2 the cost from 1 to 4 is 12, after round 3 it is 9', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'floyd-rounds');
  const cell = (row, col) => figure.locator('.mx__cell').nth(row * 5 + col).innerText();
  assert.equal(await cell(0, 3), '–', 'no route before any stopover');
  await figure.getByRole('button', { name: /Next/ }).click();
  await figure.getByRole('button', { name: /Next/ }).click();
  assert.equal(await cell(0, 3), '12');
  await figure.getByRole('button', { name: /Next/ }).click();
  assert.equal(await cell(0, 3), '9');
  await end(figure);
  assert.equal(await cell(4, 4), '0');
  assert.equal(await cell(0, 4), '–', 'town 5 has no road, so it stays unreachable');
  await context.close();
});

test('the rolling maze: the heap finds distance 6, the queue a route of 12 cells', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'maze-roll');
  await end(figure);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /distance 6/);
  await figure.getByRole('button', { name: 'Number of rolls (queue)' }).click();
  await end(figure);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /12 cells/);
  await context.close();
});

test('the Graphs 5 pieces fit a phone', async () => {
  const { context, page } = await open(390);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 390, `${name} is ${box.width}px wide`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});
