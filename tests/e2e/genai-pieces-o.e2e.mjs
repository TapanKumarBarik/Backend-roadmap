// The three pieces of the GPU track lessons 10, 11 and 13 (tensor-parallel split, pipeline schedule, cloud cost chain). Each is used the way a reader would and must show the numbers its trace
// computes (webapp/src/lib/play/traces/genai{TpSplit,Pipeline,CloudCost}.test.js check those against the lessons' own programs). Runs against the built site or a dev server (BASE=...), with
// the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces must be registered (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-tp-split', 'genai-pipeline-schedule', 'genai-cloud-cost'];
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
const fact = async (figure, label) => clean(await figure.locator('.go__fact, .go__link').filter({ has: figure.page().locator('.go__factlabel', { hasText: label }) }).first().innerText());

test('tensor-parallel split: P = 8 by columns gives 64 MiB, 448 MiB a layer, 15.03 GB a step and 25.1 to 234.9 ms; by rows at P = 2 the error is 3.55; Qwen2.5-7B does not divide 8 ways', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-tp-split');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /P = 8, A cut by columns and B by rows: largest difference from the unsplit MLP \d\.\de-1\d\./);
  assert.match(await fact(figure, 'One all-reduce tensor'), /64 MiB/);
  assert.match(await fact(figure, 'A layer'), /448 MiB/);
  assert.match(await fact(figure, 'Forward and backward'), /15\.03 GB.*128 all-reduces/);
  assert.match(await fact(figure, 'Time at the link'), /25\.1 to 234\.9 ms/);
  assert.match(await figure.locator('.go__hint', { hasText: 'data parallelism moves' }).innerText(), /25\.35 GB/);
  assert.equal(await figure.locator('.go__mat').first().locator('.go__strip').count(), 8);

  await figure.getByRole('button', { name: '2', exact: true }).click();
  await figure.getByRole('button', { name: 'By rows (the wrong way)' }).click();
  assert.match(await figure.locator('.lec-step__caption').innerText(), /P = 2, A cut by rows: largest difference from the unsplit MLP 3\.55\./);
  assert.match(await fact(figure, 'Sums across GPUs'), /2/);
  await figure.getByRole('button', { name: 'By columns, B by rows (Megatron-LM)' }).click();
  assert.match(await fact(figure, 'Weights per GPU'), /67,108,864 numbers, 128 MiB of 256 MiB/);

  await figure.getByRole('button', { name: 'Qwen2.5-7B' }).click();
  await figure.getByRole('button', { name: '8', exact: true }).click();
  assert.match(await figure.locator('.go__hint[role="status"]').innerText(), /heads 28 \/ 8 = 3\.50, kv heads 4 \/ 8 = 0\.50/);
  assert.match(await fact(figure, 'A layer'), /392 MiB/);
  await figure.getByLabel('Tokens in the micro-batch').fill('16384');
  assert.match(await fact(figure, 'One all-reduce tensor'), /112 MiB/);
  assert.match(clean(await figure.locator('.go__table tbody tr').nth(1).innerText()), /^13B 193\.7 GiB too big 96\.9 GiB too big 48\.4 GiB fits 24\.2 GiB fits P = 4$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('pipeline schedule: GPipe p = 4, m = 4 is 21 ticks and 0.4286 idle with the lesson\'s four timelines; 1F1B p = 4, m = 8 is 33 ticks, 0.2727 and holds 4', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-pipeline-schedule');
  const rows = () => figure.locator('.go__row').evaluateAll((r) => r.map((x) => x.getAttribute('aria-label')));
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^Tick 0 of 21\. Nothing has run yet\./);
  assert.deepEqual(await rows(), ['Stage 0: 0123.........aabbccdd', 'Stage 1: .0123......aabbccdd..', 'Stage 2: ..0123...aabbccdd....', 'Stage 3: ...0123aabbccdd......']);
  const next = figure.getByRole('button', { name: /Next/ });
  for (let i = 0; i < 6; i += 1) await next.click();
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^Tick 6 of 21\. Stage 0 waits\. Stage 1 waits\. Stage 2 runs the forward of micro-batch 3\. Stage 3 runs the forward of micro-batch 2\./);
  assert.equal(await figure.locator('.go__cell.is-future').count(), 4 * 21 - 4 * 6);
  await figure.locator('.lec-step__range').fill('21');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /Done: 36 of the 84 stage-ticks were idle, 0\.4286\./);
  assert.match(await fact(figure, 'Ticks to finish'), /21 12 with no idling/);
  assert.match(await fact(figure, 'Idle share'), /0\.4286 \(p - 1\) \/ \(m \+ p - 1\) = 3 \/ 7/);
  assert.match(await fact(figure, 'Micro-batches held'), /4 GPipe keeps the activations of all 4/);

  await figure.getByRole('button', { name: '1F1B, p = 4, m = 8' }).click();
  assert.deepEqual(await rows(), ['Stage 0: 0123......aa4bb5cc6dd7ee.ff.gg.hh', 'Stage 1: .012....aa3bb4cc5dd6ee7ff.gg.hh..', 'Stage 2: ..01..aa2bb3cc4dd5ee6ff7gg.hh....', 'Stage 3: ...0aa1bb2cc3dd4ee5ff6gg7hh......']);
  assert.match(await fact(figure, 'Ticks to finish'), /33 24 with no idling/);
  assert.match(await fact(figure, 'Idle share'), /0\.2727/);
  assert.match(await fact(figure, 'Micro-batches held'), /4 at most p = 4, not m = 8/);
  assert.match(await fact(figure, 'Micro-batches for under 5%'), /58/);
  await figure.getByRole('button', { name: 'GPipe: all forwards, then all backwards' }).click();
  assert.match(await fact(figure, 'Micro-batches held'), /8 GPipe keeps the activations of all 8/);
  assert.match(await fact(figure, 'Idle share'), /0\.2727/, 'the same idle share');
  assert.match(await figure.locator('.go__hint', { hasText: 'idle share does not move' }).innerText(), /not the bubble/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('cloud cost: the RTX 5090 at 32 sequences and e = 0.5 is 1,164 tokens a second and $0.33 a million; the lesson\'s day is 21.7% busy, $1.53 always on against $0.33 on demand; the 4090 does not fit 32', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-cloud-cost');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^RTX 5090, 32 sequences at e = 0\.50, busy 100%: \$0\.33 per million useful tokens\./);
  assert.match(await fact(figure, 'Price per hour'), /\$1\.39/);
  assert.match(await fact(figure, 'Tokens per second'), /1,164/);
  assert.match(await fact(figure, 'Dollars per useful million tokens'), /\$0\.33/);
  assert.match(clean(await figure.locator('.go__table tbody tr').nth(0).innerText()), /^Always on for 24 hours \$33\.36 21\.7% \$1\.53$/);
  assert.match(clean(await figure.locator('.go__table tbody tr').nth(1).innerText()), /1 wake-up of 40 s\) \$7\.25 per second \$0\.33$/);
  const api = await figure.locator('.go__list li').allInnerTexts();
  assert.match(api[0], /2,029 million tokens a month, 66% of this card's capacity \(772 tokens a second/);
  assert.match(api[1], /133%.*1,544 tokens a second.*above 100%/);

  await figure.getByRole('button', { name: "Use the lesson's day" }).click();
  assert.match(await figure.locator('.lec-step__caption').innerText(), /busy 21\.7%: \$1\.53 per million useful tokens\./);
  await figure.getByLabel('Share of the paid hours spent generating').fill('50');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /busy 5%: \$6\.64 per million useful tokens\./, 'one tenth of a percent a step: 50 is 5%');
  await figure.getByLabel('Sequences served at once, n').fill('1');
  assert.match(await fact(figure, 'Tokens per second'), /55/);
  await figure.getByLabel('Card').selectOption('RTX 4090');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /1 sequence at e = 0\.50, busy 5%/);
  await figure.getByLabel('Sequences served at once, n').fill('32');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /32 sequences do not fit the 24 GB of the RTX 4090/);
  assert.equal(await figure.locator('.go__table').count(), 0, 'no day for a batch that does not fit');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.go__gridwrap, .go__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the timeline can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-pipeline-schedule');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^Tick 2 of 21\./);
  await context.close();
});
