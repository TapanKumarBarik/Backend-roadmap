// The three pieces of the landmark-model track set H (the parameter count of lesson 07, the predictable-scaling fit of lesson 09, the supervised positions and the cache counter of lesson 10).
// Each is used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genai{ParamCount,ScalingFit,Supervised}.test.js check those against the lessons'
// own programs run in Python). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-param-count', 'genai-scaling-fit', 'genai-supervised-positions'];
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

/** The big number of the fact whose label starts with `label`. */
const fact = (figure, label) => figure.locator('.gh__fact').filter({ has: figure.page().locator('.gh__factlabel', { hasText: new RegExp(`^${label}`) }) }).locator('b').innerText();
const status = (figure) => figure.locator('.lec-step__caption').allInnerTexts();
/** The cells of the table row whose first cell starts with `first`, as one string per cell. */
const row = async (figure, first) => (await figure.locator('.gh__table tbody tr').filter({ has: figure.page().locator('th', { hasText: first }) }).first().locator('th, td').allInnerTexts()).map((t) => t.trim().replace(/\s+/g, ' '));

test('parameter count: GPT-2 small is 124,439,808 and 7,905,024 more than GPT-1 (vocabulary 7,510,272, positions 393,216, final LayerNorm 1,536); the five presets match the weight files; untying adds 38,597,376', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-param-count');
  assert.equal(await fact(figure, 'Parameters'), '124,439,808');
  assert.equal(await fact(figure, 'One block'), '7,087,872');
  assert.equal(await fact(figure, 'Token table share'), '31.0%');
  assert.match((await status(figure))[0], /GPT-2 small: the formula gives 124,439,808 and the weight file has 124,439,808 \(difference 0\)\. The GPT-2 paper's Table 2 lists 117M; the file is 1\.064 times that\./);
  const tokens = await row(figure, 'Token table');
  assert.deepEqual([tokens[1], tokens[2], tokens[4]], ['50,257 × 768', '38,597,376', '7,510,272']);
  assert.equal((await row(figure, 'Position table'))[4], '393,216');
  assert.equal((await row(figure, 'Final LayerNorm'))[4], '1,536');
  assert.equal((await row(figure, 'Blocks'))[4], '0');
  assert.equal((await row(figure, 'Total'))[2], '124,439,808');
  assert.equal((await row(figure, 'Total'))[4], '7,905,024');
  assert.match(await figure.locator('.gh__hint').filter({ hasText: 'more parameters than' }).innerText(), /GPT-2 small has 7,905,024 more parameters than GPT-1 \(openai-gpt\): token table 7,510,272, position table 393,216, final LayerNorm 1,536\. The 12 blocks of width 768 are the same size\./);

  const files = { 'GPT-1 (openai-gpt)': ['116,534,784', '26.7%'], 'GPT-2 medium': ['354,823,168', '14.5%'], 'GPT-2 large': ['774,030,080', '8.3%'], 'GPT-2 XL': ['1,557,611,200', '5.2%'] };
  for (const [name, [total, share]] of Object.entries(files)) {
    await figure.getByRole('button', { name, exact: true }).click();
    assert.equal(await fact(figure, 'Parameters'), total, name);
    assert.equal(await fact(figure, 'Token table share'), share, name);
    assert.match((await status(figure))[0], new RegExp(`the formula gives ${total} and the weight file has ${total} \\(difference 0\\)`));
  }
  assert.match((await status(figure))[0], /file is 1\.010 times that/);
  await figure.getByRole('button', { name: 'GPT-1 (openai-gpt)', exact: true }).click();
  assert.match((await status(figure))[0], /The GPT-1 paper does not state a parameter count/);

  await figure.getByRole('button', { name: 'GPT-2 small', exact: true }).click();
  await figure.getByLabel('The output layer reuses the token table (weight tying)').uncheck();
  assert.equal(await fact(figure, 'Parameters'), '163,037,184');
  assert.match((await status(figure))[0], /not one of the five released models/);
  assert.equal((await row(figure, 'Separate output matrix'))[2], '38,597,376');
  await figure.getByLabel('The output layer reuses the token table (weight tying)').check();
  await figure.getByLabel('A final LayerNorm after the last block (2 × d)').uncheck();
  assert.equal(await fact(figure, 'Parameters'), '124,438,272', '1,536 fewer without the final LayerNorm');
  await figure.getByLabel('A final LayerNorm after the last block (2 × d)').check();

  await figure.getByLabel('Compare with').selectOption('gpt2m');
  assert.match(await figure.locator('.gh__hint').filter({ hasText: 'fewer parameters than' }).innerText(), /GPT-2 small has 230,383,360 fewer parameters than GPT-2 medium/);
  await figure.getByLabel('Layers').fill('24');
  await figure.getByLabel('Width d').fill('1024');
  assert.equal(await fact(figure, 'Parameters'), '354,823,168', 'the same numbers as GPT-2 medium built by hand');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('scaling fit: the lesson\'s five small runs predict 1.5794 against a true 1.6000 (1.29% low); the 3 smallest runs 1.4880 (7.00% low); the pure power law 1.5084 (5.72% low); no noise gives 1.6001', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-scaling-fit');
  assert.match((await status(figure))[0], /With an irreducible term, all small runs: the prediction for the big run is 1\.5794 against a true 1\.6000, 1\.29% low\./);
  assert.deepEqual(await row(figure, 'With an irreducible term, all'), ['With an irreducible term, all small runs', '5', '0.874', '0.705', '0.046', '1.5794', '−1.29%']);
  assert.deepEqual(await row(figure, 'With an irreducible term, the 3'), ['With an irreducible term, the 3 smallest runs', '3', '0.119', '1.369', '0.030', '1.4880', '−7.00%']);
  assert.deepEqual(await row(figure, 'Pure power law'), ['Pure power law (floor fixed at 0), all small runs', '5', '0.000', '1.508', '0.027', '1.5084', '−5.72%']);
  assert.match(await figure.locator('.gh__hint').filter({ hasText: 'irreducible loss of' }).innerText(), /chose an irreducible loss of 0\.874; the true one is 1\.000/);
  assert.equal(await figure.locator('svg.gh__chart circle.gh__dot').count(), 5);
  assert.equal(await figure.locator('svg.gh__chart').getAttribute('role'), 'img');

  await figure.getByRole('button', { name: 'Pure power law (floor fixed at 0), all small runs' }).click();
  assert.match((await status(figure))[0], /Pure power law \(floor fixed at 0\), all small runs: the prediction for the big run is 1\.5084 against a true 1\.6000, 5\.72% low/);
  assert.equal(await figure.locator('.gh__hint').filter({ hasText: 'irreducible loss of' }).count(), 0, 'a fit with no floor has nothing to say about its floor');
  await figure.getByRole('button', { name: 'With an irreducible term, the 3 smallest runs' }).click();
  assert.match((await status(figure))[0], /prediction for the big run is 1\.4880 against a true 1\.6000, 7\.00% low/);

  await figure.getByRole('button', { name: 'With an irreducible term, all small runs' }).click();
  await figure.getByLabel('Noise (percent of each loss)').fill('0');
  assert.deepEqual(await row(figure, 'With an irreducible term, all'), ['With an irreducible term, all small runs', '5', '1.001', '0.599', '0.050', '1.6001', '0.01%']);
  assert.match((await status(figure))[0], /1\.6001 against a true 1\.6000, 0\.01% high/);
  await figure.getByLabel('Noise (percent of each loss)').fill('10');
  assert.deepEqual(await row(figure, 'With an irreducible term, all'), ['With an irreducible term, all small runs', '5', '0.027', '1.464', '0.029', '1.4913', '−6.79%']);
  await figure.getByLabel('Noise (percent of each loss)').fill('2');
  await figure.getByLabel(/^Smallest run/).fill('-10');
  assert.equal(await figure.locator('svg.gh__chart circle.gh__dot').count(), 7);
  await figure.getByLabel(/^Largest small run/).fill('-6');
  assert.equal(await figure.locator('svg.gh__chart circle.gh__dot').count(), 5, 'the runs from 1e-10 to 1e-6');
  await figure.getByLabel(/^Smallest run/).fill('-6');
  assert.equal(await figure.locator('svg.gh__chart circle.gh__dot').count(), 3, 'at least three runs are kept');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('supervised positions: 512 tokens give 511 (99.8%), 255.3 (49.9%) and 77 (15.0%) positions with a loss, 6.6 times; at 40% 205 and 2.5; the cache counter reads 119 and 6,950 positions fed, 286,650 and 7,050 score entries (40.7); GPT-2 prompt of 6 and 30 new gives 35 and 615', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-supervised-positions');
  assert.deepEqual((await row(figure, 'Causal')).slice(1), ['511', '99.8%']);
  assert.deepEqual((await row(figure, 'Prefix')).slice(1), ['255.3', '49.9%']);
  assert.deepEqual((await row(figure, 'Masked')).slice(1), ['77', '15.0%']);
  assert.match((await status(figure))[0], /Masked language model \(BERT\) reads about 6\.6 times as much text as causal modeling for the same number of supervised positions\./);
  assert.equal(await figure.locator('.gh__strip i.is-on').count(), 10);
  await figure.getByRole('button', { name: 'Causal language model (GPT)', exact: true }).click();
  assert.equal(await figure.locator('.gh__strip i.is-on').count(), 63);
  assert.match((await status(figure))[0], /reads about 1\.0 times as much text/);
  await figure.getByRole('button', { name: 'Masked language model (BERT)', exact: true }).click();
  await figure.getByLabel('Masking rate (percent of positions)').fill('40');
  assert.deepEqual((await row(figure, 'Masked')).slice(1), ['205', '40.0%']);
  assert.match((await status(figure))[0], /about 2\.5 times as much text/);
  await figure.getByLabel('Masking rate (percent of positions)').fill('15');

  const counters = figure.locator('.gh__counter');
  assert.equal(await counters.locator('b').first().innerText(), '119');
  assert.equal(await counters.locator('b').last().innerText(), '6,950');
  assert.deepEqual(await row(figure, 'Recompute everything'), ['Recompute everything at each step', '286,650']);
  assert.deepEqual(await row(figure, 'Keep earlier keys'), ['Keep earlier keys and values', '7,050']);
  assert.match(await figure.locator('.gh__hint').filter({ hasText: 'A ratio of' }).innerText(), /A ratio of 40\.7\./);

  await figure.getByRole('button', { name: 'GPT-2 prompt of 6, 30 new', exact: true }).click();
  assert.deepEqual(await counters.locator('b').allInnerTexts(), ['35', '615']);
  assert.match((await status(figure))[1], /17\.6 times as many positions/);
  await figure.getByRole('button', { name: 'Start again' }).click();
  assert.deepEqual(await counters.locator('b').allInnerTexts(), ['0', '0']);
  await figure.getByRole('button', { name: 'Next token' }).click();
  assert.deepEqual(await counters.locator('b').allInnerTexts(), ['6', '6']);
  await figure.getByRole('button', { name: 'Next token' }).click();
  assert.deepEqual(await counters.locator('b').allInnerTexts(), ['7', '13']);
  assert.match(await counters.last().innerText(), /Positions fed at the latest step: 7/);
  await figure.getByRole('button', { name: 'To the end' }).click();
  assert.deepEqual(await counters.locator('b').allInnerTexts(), ['35', '615']);
  await figure.getByRole('button', { name: 'GPT-2 prompt of 6, 150 new', exact: true }).click();
  assert.deepEqual(await counters.locator('b').allInnerTexts(), ['155', '12,075']);
  assert.match((await status(figure))[1], /77\.9 times as many positions/);
  await figure.getByRole('button', { name: 'prompt 1,000, 500 new', exact: true }).click();
  assert.deepEqual(await row(figure, 'Recompute everything'), ['Recompute everything at each step', '395,833,250']);
  assert.deepEqual(await row(figure, 'Keep earlier keys'), ['Keep earlier keys and values', '625,250']);
  assert.match(await figure.locator('.gh__hint').filter({ hasText: 'A ratio of' }).innerText(), /A ratio of 633\.1\./);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a 360 px phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gh__tablewrap')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, the chart has a text name, and the pieces work with reduced motion', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-scaling-fit');
  assert.match(await figure.locator('svg.gh__chart').getAttribute('aria-label'), /Loss against compute/);
  await figure.getByLabel('Noise (percent of each loss)').focus();
  await page.keyboard.press('ArrowRight');
  assert.match((await status(figure))[0], /the prediction for the big run is/);
  await context.close();
});
