// The three mixture-of-experts pieces of the landmark-models track (lessons 12, 13 and 14: the router and the counts, the capacity factor and the balancing loss, the experts a batch
// touches). Each is used the way a reader would and must show the numbers its lesson prints (the traces' own tests check them against the lessons' programs). Runs against the built site or
// a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-moe-router', 'genai-capacity', 'genai-experts-touched'];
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

const fact = (figure, label) => figure.locator('.gg__fact', { has: figure.page().locator('.gg__factlabel', { hasText: label }) });
const status = (figure) => figure.locator('.lec-step__caption').first();
const notComputing = (page, name) => page.waitForFunction((n) => !/Simulating/.test(document.querySelector(`.lec-play[data-play="${n}"] .lec-step__caption`).textContent), name, { timeout: 15000 });
const quiet = (problems) => problems.filter((p) => !/Aborted\(/.test(p));

test('router: token 0 of the lesson at top-2 of 4 runs experts 0 and 1 with weights 0.736 and 0.264, 1,156 stored and 596 used; top-1 uses 316; the lesson\'s table row is marked', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-moe-router');
  assert.match(await status(figure).innerText(), /Top-2 of 4 experts: expert 0 \(0\.736\) and expert 1 \(0\.264\)\. The layer stores 1,156 numbers and this token uses 596 of them \(51\.6%\)/);
  assert.equal(await figure.locator('.gg__expert.is-run').count(), 2);
  assert.match(await fact(figure, 'Stored: all experts').innerText(), /1,156/);
  assert.match(await fact(figure, 'Used by one token').innerText(), /596[\s\S]*2\.13/);
  assert.match(await figure.locator('.gg__table tr.is-now').first().innerText(), /4\s+2\s+1,156\s+596\s+2\.13/);
  await figure.getByRole('button', { name: '1', exact: true }).first().click();
  assert.match(await status(figure).innerText(), /Top-1 of 4 experts: expert 0 \(1\.000\)\. The layer stores 1,156 numbers and this token uses 316/);
  await figure.getByRole('button', { name: '8', exact: true }).click();
  await figure.getByRole('button', { name: '2', exact: true }).nth(1).click();
  assert.match(await fact(figure, 'Stored: all experts').innerText(), /2,312/);
  assert.match(await fact(figure, 'Used by one token').innerText(), /632[\s\S]*2\.26/);
  await figure.getByLabel('Router score of expert 0').fill('-3');
  await figure.getByLabel('Router score of expert 0').dispatchEvent('input');
  assert.match(await figure.locator('.gg__hint').nth(1).innerText(), /Scores of your own/);
  assert.deepEqual(quiet(problems), [], 'nothing the browser objected to');
  await context.close();
});

test('router: Mixtral 8x7B counts 46,702,792,704 total and 12,879,925,248 active (27.6%), and the random router leaves an expert idle for 4 of 6 seeds at 6 tokens and none at 600 (87 to 186)', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-moe-router');
  await figure.getByRole('button', { name: 'Mixtral 8x7B' }).click();
  assert.match(await fact(figure, 'Total parameters').innerText(), /46,702,792,704[\s\S]*to the byte/);
  assert.match(await fact(figure, 'Active per token').innerText(), /12,879,925,248/);
  assert.match(await fact(figure, 'Active / total').innerText(), /27\.6%/);
  assert.match(await fact(figure, 'Weights in 16-bit').innerText(), /93\.4 GB[\s\S]*87\.0 GiB/);
  assert.match(await fact(figure, 'Experts\' share').innerText(), /96\.6%/);
  assert.match(await status(figure).innerText(), /Mixtral stores 46,702,792,704 parameters and a token uses 12,879,925,248 of them \(27\.6%\)/);
  const seeds = figure.locator('.gg__table').last();
  assert.match(await seeds.innerText(), /0[\s\S]*1, 0, 2, 3\s+1\s+3 of 6/);
  assert.match(await seeds.innerText(), /5[\s\S]*0, 1, 4, 1\s+1\s+4 of 6/);
  assert.match(await figure.locator('.gg__hint').last().innerText(), /4 of 6 seeds leave an expert with no tokens/);
  await figure.getByRole('button', { name: '600 tokens' }).click();
  assert.match(await seeds.innerText(), /182, 141, 125, 152/);
  assert.match(await figure.locator('.gg__hint').last().innerText(), /from 87 to 186 against an even 150/);
  assert.deepEqual(quiet(problems), []);
  await context.close();
});

test('capacity: [3, 17, 18, 26] at factor 1.0 drops 13 of 64 (20.3%) and leaves 13 empty; 1.25, 1.5 and 2.0 give 6, 2, 0 dropped and 22, 34, 64 empty; 1.40 is enough', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-capacity');
  assert.match(await status(figure).innerText(), /Capacity factor 1\.00 gives each expert 16 slots: 13 of 64 tokens are dropped \(20\.3%\) and 13 of 64 slots are empty \(20%\)/);
  assert.match(await fact(figure, 'Smallest factor under 5%').innerText(), /1\.40[\s\S]*3 dropped, 31 slots empty \(34%\)/);
  await figure.getByRole('button', { name: '1.25', exact: true }).click();
  assert.match(await status(figure).innerText(), /20 slots: 6 of 64 tokens are dropped \(9\.4%\) and 22 of 80 slots are empty/);
  await figure.getByRole('button', { name: '1.50', exact: true }).click();
  assert.match(await status(figure).innerText(), /24 slots: 2 of 64 tokens are dropped \(3\.1%\) and 34 of 96/);
  await figure.getByRole('button', { name: '2.00', exact: true }).click();
  assert.match(await status(figure).innerText(), /32 slots: 0 of 64 tokens are dropped \(0\.0%\) and 64 of 128 slots are empty \(50%\)/);
  await figure.getByRole('button', { name: 'Set the factor to 1.40' }).click();
  assert.match(await status(figure).innerText(), /Capacity factor 1\.40 gives each expert 23 slots: 3 of 64/);
  await figure.getByRole('button', { name: 'One hot expert: 10, 10, 10, 34' }).click();
  assert.match(await fact(figure, 'Smallest factor under 5%').innerText(), /1\.90[\s\S]*3 dropped, 63 slots empty \(51%\)/);
  assert.deepEqual(quiet(problems), []);
  await context.close();
});

test('capacity: the auxiliary loss is 1.1361 for the lesson\'s router before training and 1.0000 after, 1.0 for even counts and 4.0 for everything to one expert; a typed count changes it', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-capacity');
  await figure.getByRole('button', { name: 'Router before training: 9, 21, 24, 10' }).click();
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /= 1\.1361\./);
  assert.match(await figure.locator('.gg__table').last().innerText(), /0\.141\s+0\.146/);
  assert.match(await figure.locator('.gg__table').last().innerText(), /2\s+24\s+0\.375\s+0\.353/);
  await figure.getByRole('button', { name: 'Same router after 200 steps: 16 each' }).click();
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /= 1\.0000\./);
  await figure.getByRole('button', { name: 'Everything to one expert' }).click();
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /= 4\.0000\./);
  await figure.getByRole('button', { name: 'Even, 16 each' }).click();
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /= 1\.0000\./);
  await figure.getByLabel('Tokens asked of expert 0').fill('32');
  await figure.getByLabel('Tokens asked of expert 1').fill('32');
  await figure.getByLabel('Tokens asked of expert 2').fill('0');
  await figure.getByLabel('Tokens asked of expert 3').fill('0');
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /= 2\.0000\./);
  await figure.getByRole('button', { name: 'P spread evenly' }).click();
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /= 1\.0000\./);
  await figure.getByRole('button', { name: 'P moved onto the idle experts' }).click();
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /= 0\.0000\./);
  assert.deepEqual(quiet(problems), []);
  await context.close();
});

test('experts touched: the lesson\'s run gives 2.00, 3.49, 5.46, 7.22, 7.92 and 8.00 experts and 22.5 to 90.2 GB; 8 tokens with top-1 gives 5.24 against the formula 5.25 and 59.1 GB; another batch says it is a fresh run', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-experts-touched');
  await notComputing(page, 'genai-experts-touched');
  assert.match(await status(figure).innerText(), /A step of 1 token, each picking 2 of 8 experts: on average 2\.00 experts are needed per layer \(formula 2\.00\), so the step reads 22\.5 GB of expert weights, 25\.0% of all 90\.2 GB/);
  const rows = figure.locator('.gg__rowitem');
  assert.equal(await rows.count(), 6);
  assert.match(await rows.nth(1).innerText(), /3\.49 of 8 experts \(formula 3\.50\)/);
  assert.match(await rows.nth(5).innerText(), /90\.2 GB/);
  await figure.getByRole('group', { name: 'Batches of the lesson\'s table' }).getByRole('button', { name: '16', exact: true }).click();
  await notComputing(page, 'genai-experts-touched');
  assert.match(await status(figure).innerText(), /on average 7\.92 experts are needed per layer \(formula 7\.92\), so the step reads 89\.3 GB of expert weights, 99\.0% of all 90\.2 GB/);
  assert.match(await fact(figure, 'Read per token').innerText(), /5\.6 GB/);
  assert.match(await figure.locator('.gg__hint').first().innerText(), /lesson's own run: the program with random\.Random\(0\)/);
  await figure.getByRole('group', { name: 'Experts per token, k' }).getByRole('button', { name: '1', exact: true }).click();
  await notComputing(page, 'genai-experts-touched');
  await figure.getByRole('group', { name: 'Batches of the lesson\'s table' }).getByRole('button', { name: '8', exact: true }).click();
  await notComputing(page, 'genai-experts-touched');
  assert.match(await status(figure).innerText(), /A step of 8 tokens, each picking 1 of 8 experts: on average 5\.24 experts are needed per layer \(formula 5\.25\), so the step reads 59\.1 GB/);
  await figure.getByLabel('Tokens in the decoding step').fill('12');
  await notComputing(page, 'genai-experts-touched');
  assert.match(await figure.locator('.gg__hint').first().innerText(), /A batch of 12 is not one of the lesson's six rows/);
  await figure.getByRole('button', { name: 'Draw again with a new seed' }).click();
  await notComputing(page, 'genai-experts-touched');
  assert.match(await figure.locator('.gg__hint').first().innerText(), /seed 1/);
  await figure.getByRole('button', { name: "Back to the lesson's run (seed 0)" }).click();
  await notComputing(page, 'genai-experts-touched');
  assert.match(await figure.locator('.gg__hint').first().innerText(), /lesson's own run/);
  assert.deepEqual(quiet(problems), []);
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    await figure.getByRole('button').first().waitFor();
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gg__tablewrap')).length);
    assert.equal(overflow, 0, `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});
