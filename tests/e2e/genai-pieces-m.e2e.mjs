// The three pieces of the GPUs and hardware track, lessons 03, 04 and 05 (roofline with a batch slider, VRAM ledger, config-to-memory calculator). Each is used the way a reader would and
// must show the numbers its trace computes (webapp/src/lib/play/traces/genai{Roofline,VramLedger,ConfigMemory}.test.js check those against the lessons' own programs, run again). Runs
// against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-roofline-batch', 'genai-vram-ledger', 'genai-config-memory'];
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
/** The value shown at the right of the row that has `label` in it (the first such row). */
const value = async (figure, label) => clean(await figure.locator('.gm__row').filter({ hasText: label }).first().locator('b').innerText());
const caption = async (figure) => clean(await figure.locator('.lec-step__caption').first().innerText());

test('roofline: the 7B model on the H100 is 4.179 ms and memory-bound up to B = 256, then 14.488 ms and compute-bound at 1,024; the laptop model flips between 64 and 256', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-roofline-batch');
  const slider = figure.getByLabel('Batch size B (sequences decoded together)');
  assert.equal(await caption(figure), 'At B = 1 one decode step takes 4.179 ms and is memory-bound: 239 tokens/s in total, 239 tokens/s for each user.');
  assert.equal(await value(figure, 'Ridge point of this GPU'), '295 FLOP/B');
  assert.equal(await value(figure, 'Last batch that is still memory-bound'), '295');
  assert.equal(await value(figure, 'First batch where that layer is compute-bound'), '346');

  await slider.fill('3');
  assert.match(await caption(figure), /^At B = 8 one decode step takes 4\.179 ms and is memory-bound: 1,914 tokens\/s in total, 239 tokens\/s for each user\.$/);
  await slider.fill('8');
  assert.match(await caption(figure), /^At B = 256 .* 4\.179 ms and is memory-bound: 61,257 tokens\/s in total, 239/);
  await slider.fill('10');
  assert.match(await caption(figure), /^At B = 1,024 one decode step takes 14\.488 ms and is compute-bound: 70,679 tokens\/s in total, 69 tokens\/s for each user\.$/);
  assert.equal(await figure.locator('.gm__bar.is-step').count(), 1, 'one of the two times is the step');
  assert.match(await figure.locator('.gm__bar.is-step').innerText(), /Do the arithmetic for 1,024 tokens[\s\S]*this is the step/);

  await figure.getByRole('button', { name: /laptop GPU/ }).click();
  await figure.getByRole('button', { name: /SmolLM2-135M/ }).click();
  await slider.fill('6');
  assert.match(await caption(figure), /^At B = 64 one decode step takes 1\.150 ms and is memory-bound: 55,667 tokens\/s in total, 870 tokens\/s for each user\.$/);
  await slider.fill('8');
  assert.match(await caption(figure), /^At B = 256 one decode step takes 3\.075 ms and is compute-bound: 83,262 tokens\/s in total, 325 tokens\/s for each user\.$/);
  assert.equal(await value(figure, 'Ridge point of this GPU'), '96 FLOP/B');
  assert.equal(await value(figure, 'Last batch that is still memory-bound'), '95');
  assert.equal(await value(figure, 'First batch where that layer is compute-bound'), '101');
  const row = clean(await figure.locator('.gm__tbl tr', { hasText: 'matmul 256^3' }).first().innerText());
  assert.match(row, /85\.33 19\.97T 89\.1% memory$/);

  await figure.getByRole('button', { name: /A100/ }).click();
  assert.equal(await value(figure, 'Ridge point of this GPU'), '153 FLOP/B');
  assert.equal(await value(figure, 'First batch where that layer is compute-bound'), '166');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('roofline: the measured laptop sweep is shown as printed (0.704 ms, 181,802 tokens/s, ratio 1.09 at B = 128), with the chosen batch marked', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-roofline-batch');
  await figure.getByLabel('Batch size B (sequences decoded together)').fill('7');
  const text = clean(await figure.locator('.gm__hint[role="status"]').innerText());
  assert.equal(text, 'Measured on the laptop at B = 128: 0.704 ms per step, 181,802 tokens/s, 24.40 TFLOP/s against a roof of 22.42 (ratio 1.09, compute-bound).');
  assert.equal(await figure.locator('.gm__tbl tr.is-chosen').count(), 1);
  assert.match(clean(await figure.locator('.gm__tbl tr.is-chosen').innerText()), /^128 124\.12 0\.704 181,802/);
  assert.equal(await figure.locator('.gm__tbl.is-wide tbody tr').count(), 12);
  await context.close();
});

test('VRAM ledger: the lesson\'s columns (8B 4-bit x 16 users is 12,021 MiB and the cache is twice the weights; training 8B is 122,532 MiB)', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-vram-ledger');
  assert.equal(await value(figure, 'Weights'), '3,829 MiB');
  assert.equal(await value(figure, 'KV cache'), '8,192 MiB');
  assert.equal(await value(figure, 'Counted total'), '12,021 MiB');
  assert.match(await caption(figure), /^Counted total 12,021 MiB; the largest category is KV cache \(8,192 MiB\)\. It does not fit the 6,086 MiB laptop GPU and fits an 80 GiB card\.$/);
  assert.match(clean(await figure.locator('.gm__card').first().innerText()), /does NOT fit/);
  assert.match(clean(await figure.locator('.gm__card').nth(1).innerText()), /fits \(15%\)/);
  assert.match(clean(await figure.locator('.gm__hint').last().innerText()), /serve 8B 4bit 16.4k/);

  await figure.getByRole('button', { name: 'serve 8B bf16 1x4096' }).click();
  assert.deepEqual([await value(figure, 'Weights'), await value(figure, 'KV cache'), await value(figure, 'Counted total')], ['15,317 MiB', '512 MiB', '15,829 MiB']);
  await figure.getByRole('button', { name: 'serve 8B 4bit 1x4096' }).click();
  assert.equal(await value(figure, 'Counted total'), '4,341 MiB');
  assert.match(await caption(figure), /It fits the 6,086 MiB laptop GPU/);
  await figure.getByRole('button', { name: 'serve 360M 16x1024' }).click();
  assert.deepEqual([await value(figure, 'Weights'), await value(figure, 'KV cache'), await value(figure, 'Counted total')], ['690 MiB', '640 MiB', '1,330 MiB']);

  await figure.getByRole('button', { name: 'train 8B mixed' }).click();
  assert.deepEqual([await value(figure, 'Weights'), await value(figure, 'Gradients'), await value(figure, 'Optimizer states'), await value(figure, 'Counted total')], ['15,317 MiB', '15,317 MiB', '91,899 MiB', '122,532 MiB']);
  assert.match(await caption(figure), /the largest category is Optimizer states \(91,899 MiB\)\. It does not fit the 6,086 MiB laptop GPU and does not fit an 80 GiB card\./);
  assert.equal(await figure.getByLabel('Concurrent sequences').isHidden(), true, 'training has no users to set');
  await figure.getByRole('button', { name: 'train 135M fp32' }).click();
  assert.equal(await value(figure, 'Counted total'), '2,053 MiB');

  await figure.getByRole('button', { name: 'Serve it' }).click();
  await figure.getByRole('button', { name: '4-bit (0.5 B)' }).click();
  await figure.getByRole('button', { name: 'Llama-3-8B' }).click();
  await figure.getByLabel('Concurrent sequences').fill('1');
  await figure.getByLabel('Tokens per sequence').fill('4');
  assert.equal(await value(figure, 'KV cache'), '512 MiB');
  assert.match(clean(await figure.locator('.gm__hint', { hasText: 'room for' }).innerText()), /room for 4 sequences on the laptop GPU and 152 on an 80 GiB card/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('config calculator: Mistral-7B is 7,241,732,096 parameters, exactly its files, 13.49 GiB in 16 bits, 128 KiB of cache per token and 26.19 GiB for ten users of 8,192 tokens', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-config-memory');
  assert.equal(await value(figure, 'Total parameters'), '7,241,732,096');
  assert.match(clean(await figure.locator('.gm__hint[role="status"]').innerText()), /^Mistral-7B: the formula gives exactly the 7,241,732,096 parameters/);
  assert.equal(await value(figure, 'Weights, 16-bit'), '13.49 GiB');
  assert.equal(await value(figure, 'Training states'), '107.9 GiB');
  assert.equal(await value(figure, 'Cache per token'), '131,072 B');
  assert.equal(await value(figure, 'Cache with plain multi-head attention'), '4x');
  assert.equal(await value(figure, 'KV cache, 10'), '10.00 GiB');
  assert.equal(await value(figure, 'Overhead allowance'), '2.70 GiB');
  assert.equal(clean(await figure.locator('.gm__row.is-total').last().locator('b').innerText()), '26.19 GiB');
  assert.match(await caption(figure), /^26\.19 GiB needed against the 80 GiB card: fits\./);

  await figure.getByLabel('Tokens per sequence').fill('3');
  assert.match(await caption(figure), /at most 127 sequences of 4,096 tokens fit\.$/);
  await figure.getByRole('button', { name: 'Laptop GPU, 6,086 MiB' }).click();
  assert.match(await caption(figure), /against the Laptop GPU, 6,086 MiB: does not fit\. .* at most 0 sequences of 4,096 tokens fit\.$/);

  await figure.getByRole('button', { name: 'Llama-2-7B' }).click();
  assert.equal(await value(figure, 'Total parameters'), '6,738,415,616');
  assert.match(clean(await figure.locator('.gm__hint[role="status"]').innerText()), /4,096 fewer than the 6,738,419,712 its files hold\. The lesson explains it/);
  assert.equal(await value(figure, 'Cache per token'), '524,288 B');
  assert.equal(await value(figure, 'Cache with plain multi-head attention'), '1x');

  await figure.getByRole('button', { name: 'Qwen2.5-7B' }).click();
  assert.equal(await value(figure, 'Total parameters'), '7,615,616,512');
  await figure.getByLabel('Bias on q, k and v (Qwen-style)').uncheck();
  assert.equal(await value(figure, 'Total parameters'), '7,615,487,488');
  assert.match(clean(await figure.locator('.gm__hint[role="status"]').innerText()), /Your own configuration/);

  await figure.getByRole('button', { name: 'Mixtral-8x7B' }).click();
  assert.equal(await value(figure, 'Total parameters'), '46,702,792,704');
  assert.equal(await value(figure, 'Active parameters per token'), '12.88B = 24.0 GiB');
  assert.equal(await value(figure, 'Weights, 16-bit'), '86.99 GiB');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a 360 px phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gm__scroll')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page scrolls sideways');
  await context.close();
});
