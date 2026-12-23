// The three pieces of Graphs 3 (lecture 81): Kahn's algorithm, Dijkstra's algorithm and union-find. Each answers a click with what the lecture prints. Runs against the
// built site (npm run preview) or a dev server (BASE=http://localhost:5194). The lecture is the test's own, served as a lesson page, like tests/e2e/play.e2e.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['topo-ready', 'dijkstra-heap', 'union-find'];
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

/** The text drawn in the piece's picture (SVG elements have no innerText). */
const svgTexts = (figure) => figure.locator('svg text').evaluateAll((els) => els.map((el) => el.textContent));
const svgText = async (figure) => (await svgTexts(figure)).join(' ');

/** Presses Next until it is disabled, and returns the caption at the last step. */
async function toTheEnd(figure) {
  const next = figure.getByRole('button', { name: /Next/ });
  for (let i = 0; i < 40 && !(await next.isDisabled()); i += 1) await next.click();
  return (await figure.locator('.lec-step__caption').innerText()).replace(/\s+/g, ' ');
}

test('Kahn: a queue places 2 3 6 5 4 1, a heap 2 3 5 1 6 4, and the road 1 to 3 leaves four jobs stuck', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'topo-ready');
  assert.match(await toTheEnd(figure), /All 6 jobs are placed after 5 road reads: 2 3 6 5 4 1\./);
  await figure.getByRole('button', { name: 'A heap', exact: true }).click();
  assert.match(await toTheEnd(figure), /5 road reads: 2 3 5 1 6 4\./);
  const svg = await svgText(figure);
  assert.match(svg, /2\s+3\s+5\s+1\s+6\s+4/, 'the placed jobs are drawn');
  await figure.getByRole('button', { name: /plus the road 1/ }).click();
  assert.match(await toTheEnd(figure), /only 2 of 6 are placed\. Jobs 1, 3, 4, 5 are on the loop or wait for it\./);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('Dijkstra: the heap skips two old pairs and ends at 0 3 1 4 7; BFS adding minutes ends at 0 4 1 5 8', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'dijkstra-heap');
  const next = figure.getByRole('button', { name: /Next/ });
  const seen = [];
  for (let i = 0; i < 10 && !(await next.isDisabled()); i += 1) {
    await next.click();
    seen.push((await figure.locator('.lec-step__caption').innerText()).replace(/\s+/g, ' '));
  }
  assert.equal(seen.filter((c) => /older, longer pair is skipped/.test(c)).length, 2);
  assert.match(seen.at(-1), /Stop 6 was never reached/);
  assert.match(await svgText(figure), /0\s+3\s+1\s+4\s+7/);
  await figure.getByRole('button', { name: 'BFS adding minutes' }).click();
  await toTheEnd(figure);
  assert.match(await svgText(figure), /0\s+4\s+1\s+5\s+8/);
  await context.close();
});

test('union-find: eight stops end in one group, and halving the path cuts the steps walked from 24 to 9', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'union-find');
  const steps = async () => {
    const texts = await svgTexts(figure);
    return Number(texts[texts.indexOf('Steps walked') + 1]);
  };
  await toTheEnd(figure);
  assert.equal(await steps(), 24);
  await figure.getByRole('button', { name: 'Up the path, halving it' }).click();
  await toTheEnd(figure);
  assert.equal(await steps(), 9);
  const texts = await svgTexts(figure);
  assert.equal(texts[texts.indexOf('Groups') + 1], '1');
  await context.close();
});

test('the three pieces fit a phone and their buttons are touch sized', async () => {
  const { context, page } = await open(390, 800);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 390, `${name} fits the width of a phone`);
    for (const button of await figure.getByRole('button').all()) {
      const b = await button.boundingBox();
      assert.ok(b.height >= 30, `${name}: a button is at least 30 px tall`);
    }
  }
  await context.close();
});
