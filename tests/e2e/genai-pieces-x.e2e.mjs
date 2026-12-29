// The four pieces of the embeddings and vector databases track lessons 03, 04, 08 and 13 (three metrics on four documents, distances bunching with the dimension, windows that overlap, a toy IVF index
// probed list by list). Each is used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genaiEmb{Metrics,Concentration,Overlap,Ivf}.test.js check those
// against the lessons' own programs). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces must be
// registered (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-emb-metrics', 'genai-emb-concentration', 'genai-emb-overlap', 'genai-emb-ivf'];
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

const clean = (s) => s.replace(/\s+/g, ' ').trim();
/** The text of the fact box whose label starts with `label`. */
const fact = async (figure, label) => clean(await figure.locator('.gx__fact').filter({ has: figure.page().locator('.gx__factlabel', { hasText: label }) }).first().innerText());

test('three metrics: the lesson\'s four documents give three orders, the lab\'s B = [0.5, 0.1] keeps them, dividing by length gives one, and 0.85 converts to 0.15 and 0.5477', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-emb-metrics');
  const caption = figure.locator('.lec-step__caption');
  assert.equal(clean(await caption.innerText()), 'Three metrics, different questions: dot product A > C > B > D, cosine A > B > C > D, L2 distance B > D > C > A.');
  assert.match(clean(await figure.locator('.gx__table').first().locator('tbody tr').nth(2).innerText()), /^C \[2, 1\.5\] 2\.500 2\.300 0\.902 1\.640$/);

  await figure.getByRole('button', { name: 'Lab: B = [0.5, 0.1]' }).click();
  assert.match(clean(await figure.locator('.gx__table').first().locator('tbody tr').nth(1).innerText()), /^B \[0\.5, 0\.1\] 0\.510 0\.520 1\.000 0\.510$/);
  assert.match(clean(await caption.innerText()), /dot product A > C > B > D, cosine A > B > C > D, L2 distance B > D > C > A/);

  await figure.getByLabel('Divide every vector, the query included, by its own length').check();
  assert.equal(clean(await caption.innerText()), 'All three metrics give the same order: A > B > C > D.');
  await figure.getByLabel('Divide every vector, the query included, by its own length').uncheck();
  await figure.getByLabel('A, first number').fill('0.1');
  assert.doesNotMatch(clean(await caption.innerText()), /dot product A > C > B > D/);
  await figure.getByRole('button', { name: 'The lesson\'s four documents' }).click();
  assert.match(clean(await caption.innerText()), /^Three metrics, different questions: dot product A > C > B > D/);

  assert.match(await fact(figure, 'Cosine distance'), /0\.15/);
  assert.match(await fact(figure, 'L2 distance'), /0\.5477/);
  assert.match(await fact(figure, 'Slip'), /0\.63875/);
  assert.match(clean(await figure.locator('tr.is-now').innerText()), /^0\.85 0\.15 0\.5477$/);
  await figure.getByLabel('Cosine threshold t').fill('50');
  assert.match(await fact(figure, 'L2 distance'), /1\.0000/);
  assert.equal(await figure.locator('tr.is-now').count(), 1);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('distance concentration: d = 128 is spread 0.053 and contrast 0.31, d = 1,024 is 0.019 and 0.10, d = 2 is 0.509 and 37.53, and the 5-degree sheet keeps 4.17', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-emb-concentration');
  const caption = figure.locator('.lec-step__caption');
  const slider = figure.getByLabel('Numbers per vector');
  assert.match(clean(await caption.innerText()), /^At 128 numbers per vector the spread of the distances \(std \/ mean\) is 0\.053, and the farthest point is 31 percent farther than the nearest \(contrast 0\.31\)\.$/);
  assert.match(await fact(figure, 'Mean distance'), /15\.59/);
  assert.match(await fact(figure, 'Spread'), /0\.053 the lesson's formula 1\/sqrt\(2d\) = 0\.062/);
  assert.equal(await figure.locator('.gx__tick').count(), 120);
  assert.match(clean(await figure.locator('tr.is-now').innerText()), /^128 15\.59 0\.053 0\.062 0\.31$/);

  await slider.fill('5');
  assert.match(clean(await caption.innerText()), /^At 1,024 numbers per vector the spread of the distances \(std \/ mean\) is 0\.019, and the farthest point is 10 percent farther than the nearest \(contrast 0\.10\)\.$/);
  await slider.fill('0');
  assert.match(clean(await caption.innerText()), /is 0\.509, and the farthest point is 38\.5 times as far as the nearest \(contrast 37\.53\)\./);
  await slider.fill('6');
  assert.match(clean(await caption.innerText()), /only 5 degrees of freedom: the farthest point is 5\.2 times as far as the nearest \(contrast 4\.17\), where random points at 512 numbers give 0\.14\./);
  assert.match(clean(await figure.locator('tr.is-now').innerText()), /^5 degrees of freedom in 512 .* 4\.17$/);
  assert.match(clean(await figure.locator('.gx__table').last().locator('tbody tr').nth(6).innerText()), /^384 10\^-376\.7 97\.8918%$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('overlap: at O = 16 an answer of 33 starting at 40 is cut, 42 chunks and 0.667 survive; O = 32 holds it, O = 0 keeps 0.504; the table is the lesson\'s', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-emb-overlap');
  const caption = figure.locator('.lec-step__caption');
  assert.equal(clean(await caption.innerText()), 'An answer of 33 tokens starting at token 40 (tokens 40 to 73) is cut: no window holds it whole, so no single chunk has all of it.');
  assert.match(await fact(figure, 'Chunks'), /^Chunks for 2,000 tokens 42 /);
  assert.match(await fact(figure, 'Index size'), /1\.33 x/);
  assert.match(await fact(figure, 'Start positions'), /0\.667/);
  assert.match(await fact(figure, 'Always whole'), /17 tokens/);
  assert.match(clean(await figure.locator('.gx__table tbody tr').nth(2).innerText()), /^16 42 1\.33 1\.000 0\.667 0\.357 0\.021$/);
  assert.equal(await figure.locator('.gx__answer.is-cut').count(), 1);

  await figure.getByRole('button', { name: 'Overlap 32' }).click();
  assert.match(clean(await caption.innerText()), /sits whole inside window 1 \(tokens 32 to 96\)\./);
  assert.match(await fact(figure, 'Chunks'), /^Chunks for 2,000 tokens 62 /);
  assert.match(await fact(figure, 'Start positions'), /1\.000/);
  assert.equal(await figure.locator('.gx__win.is-holds').count(), 1);
  await figure.getByRole('button', { name: 'No overlap' }).click();
  assert.match(await fact(figure, 'Chunks'), /^Chunks for 2,000 tokens 32 /);
  assert.match(await fact(figure, 'Start positions'), /0\.504/);
  await figure.getByLabel('Answer length L (tokens)').fill('16');
  assert.match(await fact(figure, 'Start positions'), /0\.766/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('toy IVF: query 0 after 4 probes has 5 of 10 found and 283 scored, the table row for nprobe 4 is 0.620, 306 and 15%; query 7 gets 4 of 10', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-emb-ivf');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^Query 0\. Exact search scores all 2,000 vectors/);
  assert.deepEqual((await figure.locator('.gx__table tbody tr').allInnerTexts()).map(clean), ['1 0.270 99 5%', '2 0.418 165 8%', '4 0.620 306 15%', '8 0.820 576 29%']);
  const next = figure.getByRole('button', { name: /Next/ });
  for (let i = 0; i < 4; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /^Probe 4: the list of centre 177 holds 100 vectors and 1 of the 10 true neighbours\. So far 5 of 10 found \(recall@10 = 0\.5\), 283 vectors scored \(14 percent of the exact scan/);
  assert.match(await fact(figure, 'Found by this query'), /5 \/ 10/);
  assert.match(await fact(figure, 'Mean recall'), /0\.620/);
  assert.equal(clean(await figure.locator('tr.is-now').innerText()), '4 0.620 306 15%');
  assert.equal(await figure.locator('.gx__slots--10 .gx__slot.is-reached').count(), 4);

  await figure.getByLabel('Query (0 to 49)').fill('7');
  assert.match(await fact(figure, 'Found by this query'), /4 \/ 10/);
  assert.match(await fact(figure, 'Vectors scored by this query'), /392/);
  for (let i = 0; i < 26; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /^Probe 30: every list is probed, so all 10 true neighbours are found, at the price of 2,030 scores/);
  assert.match(await fact(figure, 'Found by this query'), /10 \/ 10/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gx__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the probes can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-emb-ivf');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(clean(await figure.locator('.lec-step__caption').innerText()), /^Probe 2:/);
  await page.keyboard.press('Home');
  assert.match(clean(await figure.locator('.lec-step__caption').innerText()), /^Query 0\./);
  await context.close();
});
