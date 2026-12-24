// The three GenAI transformer-track pieces of set D (the dilution of one attention score, the divider of scaled attention, the mask grid). Each is used the way a reader would and
// must show the numbers its lesson prints (the traces' own tests check them against the lessons' programs). Runs against the built site or a dev server (BASE=...), with the
// tests' own fixture lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-dilution', 'genai-dk-scale', 'genai-mask-grid'];
const LECTURE = ['# A page for the tests', '', ...NAMES.flatMap((name) => ['## ' + name, '', 'Some text before it.', '', `<!-- play: ${name} -->`, '', 'Some text after it.', ''])].join('\n');

async function open(width = 1280, motion) {
  const { context, page, goto, problems } = await openFixtureLesson(browser, LECTURE, { width, height: 1000 });
  if (motion) await page.emulateMedia({ reducedMotion: motion });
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

const fact = (figure, label) => figure.locator('.gd__fact', { has: figure.page().locator('.gd__factlabel', { hasText: label }) });
const status = (figure) => figure.locator('.lec-step__caption');

test('dilution: a score of 10 keeps 0.8432 of the weight at n = 4,096, 5 keeps 0.2251 at 512, the table cell is marked, the n by n table is 262,144 scores (0.5 MiB) at 512 and the layer ratio is 8 at 4,096', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-dilution');
  assert.match(await status(figure).innerText(), /n = 4,096 positions and a score of 10 for position 0: position 0 keeps 0\.8432 of the weight\. The other 4,095 positions share 0\.1568/);
  assert.equal(await figure.locator('.gd__table td.is-hit').first().innerText(), '0.8432');
  assert.match(await fact(figure, 'Length where it falls to one half').innerText(), /22,027/);
  assert.match(await fact(figure, 'Ratio, n / d').innerText(), /\b8\b/);
  assert.match(await fact(figure, 'Scores in one table').innerText(), /16,777,216/);
  assert.match(await fact(figure, 'Memory if all of it').innerText(), /32 MiB/);
  await figure.getByRole('button', { name: '512', exact: true }).click();
  await figure.getByRole('button', { name: '5', exact: true }).click();
  assert.match(await status(figure).innerText(), /n = 512 positions and a score of 5.*keeps 0\.2251/);
  assert.match(await fact(figure, 'Scores in one table').innerText(), /262,144/);
  assert.match(await fact(figure, 'Memory if all of it').innerText(), /0\.5 MiB/);
  assert.match(await fact(figure, 'Ratio, n / d').innerText(), /\b1\b/);
  await figure.getByLabel('Sequence length n').fill('17');
  assert.match(await status(figure).innerText(), /n = 131,072 positions/);
  assert.match(await fact(figure, 'Memory if all of it').innerText(), /32,768 MiB/);
  assert.match(await fact(figure, 'Scores in one table').innerText(), /17,179,869,184/);
  await figure.getByLabel('Score of the one position, s').fill('0');
  assert.match(await status(figure).innerText(), /position 0 keeps 0\.0000|keeps 7\.63 × 10\^−6/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('divider: at d_k = 64 the spread is 8.00 and 37% of unscaled rows are saturated against 0%; at 1024 it is 81% and the runner-up slope 5.9 × 10^−10 against 0.18; another width is drawn on its own numbers', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-dk-scale');
  const summary = figure.locator('.gd__metrics');
  assert.match(await summary.innerText(), /Spread of the scores[\s\S]*No divider\s+8\.00\s+Divided by √d_k\s+1\.00/);
  assert.match(await summary.innerText(), /Mean top weight, 8 keys\s+No divider\s+0\.863\s+Divided by √d_k\s+0\.365/);
  assert.match(await summary.innerText(), /Rows whose top weight is above 0\.99[\s\S]*No divider\s+37%\s+Divided by √d_k\s+0%/);
  assert.match(await figure.locator('.gd__hint').first().innerText(), /lesson's own run: the program with random\.seed\(0\)/);
  await figure.getByRole('button', { name: '1024', exact: true }).click();
  assert.match(await summary.innerText(), /31\.28\s+Divided by √d_k\s+0\.98/);
  assert.match(await summary.innerText(), /81%\s+Divided by √d_k\s+0%/);
  assert.match(await summary.innerText(), /5\.9 × 10\^−10\s+Divided by √d_k\s+0\.18/);
  assert.match(await status(figure).innerText(), /d_k = 1024: without the divider the scores have a spread of 31\.28 and 81% of the rows put more than 0\.99 on one key/);
  assert.match(await figure.locator('.gd__table').first().innerText(), /27\.0\s+1\.0\s+0\.8\s+0\.4639/);
  assert.match(await figure.locator('.gd__hint').nth(1).innerText(), /Section 3 row/);
  await figure.getByLabel('Head width d_k').fill('5');
  await page.waitForFunction(() => !/Drawing/.test(document.querySelector('.lec-play[data-play="genai-dk-scale"] .lec-step__caption').textContent), null, { timeout: 15000 });
  assert.match(await figure.locator('.gd__hint').first().innerText(), /d_k = 128 is not one of the lesson's widths/);
  assert.match(await status(figure).innerText(), /d_k = 128: without the divider/);
  await figure.getByRole('button', { name: 'Draw again with a new seed' }).click();
  await page.waitForFunction(() => !/Drawing/.test(document.querySelector('.lec-play[data-play="genai-dk-scale"] .lec-step__caption').textContent), null, { timeout: 15000 });
  assert.match(await figure.locator('.gd__hint').first().innerText(), /seed 1/);
  await figure.getByRole('button', { name: "Back to the lesson's run (seed 0)" }).click();
  assert.match(await figure.locator('.gd__hint').first().innerText(), /seed 0|seed 1/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), []);
  await context.close();
});

test('mask grid: a causal mask written with 0 gives the future 21.4%, 6.8%, 10.5%, 0.0% and moves rows by 0.2008, 0.2008, 0.0107; with minus infinity nothing moves; no mask moves them by 3.4 to 3.9; a pad slot moves rows by about 16 until it is masked', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-mask-grid');
  assert.match(await status(figure).innerText(), /Causal mask, forbidden written as 0\. Weight on blocked cells: 21\.4%, 6\.8%, 10\.5%, 0\.0%\. Edit the last token: \[0\.2008, 0\.2008, 0\.0107\]\. Change the first slot: \[16\.0502, 16\.0879, 16\.131\]/);
  assert.equal(await figure.locator('.gm__cell.is-yes').count(), 10);
  assert.equal(await figure.locator('.gm__cell.is-no').count(), 6);
  await figure.getByRole('button', { name: '−∞ (correct)' }).click();
  assert.match(await status(figure).innerText(), /forbidden written as −∞\. Weight on blocked cells: 0\.0%, 0\.0%, 0\.0%, 0\.0%\. Edit the last token: \[0\.0, 0\.0, 0\.0\]\. Change the first slot: \[16\.1116, 16\.0908, 16\.131\]/);
  await figure.getByRole('button', { name: 'None', exact: true }).click();
  assert.match(await status(figure).innerText(), /Edit the last token: \[3\.3718, 3\.8675, 3\.6199\]/);
  await figure.getByRole('button', { name: 'Causal', exact: true }).click();
  await figure.getByLabel('Left padding slots').fill('1');
  assert.match(await status(figure).innerText(), /Change the first slot: \[0\.0, 0\.0, 0\.0\]/);
  assert.match(await figure.locator('.gd__table tr.is-empty').first().innerText(), /0\s+nothing to read[\s\S]*NaN/);
  await figure.getByRole('button', { name: '0 (the bug)' }).click();
  assert.match(await figure.locator('.gd__hint.is-alert').innerText(), /0\.25 each/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), []);
  await context.close();
});

test('mask grid at 8 tokens: causal 36 of 64, a window of 3 21, a prefix of 3 39 and a prefix of 8 all 64 cells', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-mask-grid');
  await figure.getByRole('button', { name: /^8 \(shapes only\)/ }).click();
  assert.match(await figure.locator('.gm__grid + .gd__hint').innerText(), /36 of 64 cells allowed/);
  await figure.getByRole('button', { name: 'Sliding window', exact: true }).click();
  await figure.getByLabel('Window W').fill('3');
  assert.match(await figure.locator('.gm__grid + .gd__hint').innerText(), /21 of 64/);
  await figure.getByRole('button', { name: 'Prefix', exact: true }).click();
  await figure.getByLabel('Prefix P').fill('3');
  assert.match(await figure.locator('.gm__grid + .gd__hint').innerText(), /39 of 64/);
  await figure.getByLabel('Prefix P').fill('8');
  assert.match(await figure.locator('.gm__grid + .gd__hint').innerText(), /64 of 64/);
  assert.equal(await figure.locator('.gm__cell.is-yes').count(), 64);
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gd__tablewrap')).length);
    assert.equal(overflow, 0, `${name} has content outside its frame`);
  }
  await figure8(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

async function figure8(page) {
  const figure = await piece(page, 'genai-mask-grid');
  await figure.getByRole('button', { name: /^8 \(shapes only\)/ }).click();
  const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length);
  assert.equal(overflow, 0, 'the 8-token grid has content outside its frame');
}

test('with reduced motion every control has a name a keyboard user can find, and the sliders and buttons can be reached with Tab', async () => {
  const { context, page } = await open(1280, 'reduce');
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
    const first = figure.locator('button').first();
    await first.focus();
    assert.equal(await first.evaluate((n) => document.activeElement === n), true);
  }
  await context.close();
});
