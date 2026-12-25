// The three pieces of the GPUs-and-hardware track lessons 06, 08 and 09 (bit fields, online softmax, ring all-reduce). Each is used the way a reader would and must show the numbers its trace
// computes (webapp/src/lib/play/traces/genai{Bits,OnlineSoftmax,Ring}.test.js check those against the lessons' own programs and printed output). Runs against the built site or a dev
// server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-bit-fields', 'genai-online-softmax', 'genai-ring-allreduce'];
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
const next = async (figure, times) => { for (let i = 0; i < times; i += 1) await figure.getByRole('button', { name: /Next/ }).click(); };

test('bit fields: 0.1 in FP16 is 0 01011 1001100110 = 0.0999755859375, BF16 turns 65504 into 65536, and pattern 0x4680 is 6.5', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-bit-fields');
  const caption = figure.locator('.lec-step__caption');
  assert.equal(clean(await caption.innerText()), 'FP16 pattern 0 01011 1001100110: (1 + 614/1024) × 2^(11 − 15). The value is 0.0999755859375.');
  assert.match(clean(await figure.locator('.gn__hint.gn__mono').innerText()), /^As a 16-bit word: 0x2E66$/);

  await figure.getByRole('button', { name: 'FP32', exact: true }).click();
  assert.match(clean(await caption.innerText()), /^FP32 pattern 0 01111011 10011001100110011001101: .* The value is 0\.10000000149011612\.$/);
  await figure.getByRole('button', { name: 'BF16', exact: true }).click();
  assert.match(clean(await caption.innerText()), /^BF16 pattern 0 01111011 1001101: .* The value is 0\.10009765625\.$/);

  await figure.getByRole('button', { name: '65504', exact: true }).click();
  assert.match(clean(await caption.innerText()), /^BF16 pattern 0 10001111 0000000: .* The value is 65536\.0\.$/);
  await figure.getByRole('button', { name: 'FP16', exact: true }).click();
  assert.match(clean(await caption.innerText()), /^FP16 pattern 0 11110 1111111111: .* The value is 65504\.0\.$/);

  await figure.getByRole('button', { name: 'FP16 pattern 0x4680' }).click();
  assert.equal(clean(await caption.innerText()), 'FP16 pattern 0 10001 1010000000: (1 + 640/1024) × 2^(17 − 15). The value is 6.5.');
  await context.close();
  assert.deepEqual(problems, [], 'nothing the browser objected to');
});

test('bit fields: typing a number and clicking a bit both change the pattern; 2049 in FP16 is stored as 2048; too large is infinity', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-bit-fields');
  const caption = figure.locator('.lec-step__caption');
  await figure.getByRole('button', { name: '2049', exact: true }).click();
  assert.match(clean(await caption.innerText()), /The value is 2048\.0\.$/);
  assert.match(clean(await figure.locator('.gn__fact').filter({ hasText: 'Rounding error' }).innerText()), /1\.00e\+0/);

  await figure.getByLabel('Number to store (or inf, nan)').fill('70000');
  assert.match(clean(await caption.innerText()), /^FP16 pattern 0 11111 0000000000: infinity.* The value is inf\.$/);
  await figure.getByLabel('Number to store (or inf, nan)').fill('banana');
  assert.equal(await figure.locator('p[role="alert"]').isVisible(), true, 'a word that is not a number is called out');

  await figure.getByLabel('Number to store (or inf, nan)').fill('1');
  assert.match(clean(await caption.innerText()), /The value is 1\.0\.$/);
  await figure.getByRole('button', { name: /^sign bit, off/ }).click();
  assert.match(clean(await caption.innerText()), /^FP16 pattern 1 01111 0000000000: −\(1 \+ 0\/1024\) × 2\^\(15 − 15\)\. The value is -1\.0\.$/);
  assert.match(clean(await figure.locator('.gn__fact').filter({ hasText: 'The number you typed' }).innerText()), /you set the bits/);
  await context.close();
});

test('online softmax: the lesson\'s six logits two at a time give d = 1.3679, 1.5853, 1.6330 with the factors 0.0000, 0.3679, 0.3679', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-online-softmax');
  await next(figure, 1);
  assert.match(clean(await figure.locator('.gn__update').innerText()), /^first chunk: d = 0 × 0 \+ 1\.3679 = 1\.3679$/);
  await next(figure, 1);
  assert.match(clean(await figure.locator('.gn__update').innerText()), /^d = 1\.3679 × 0\.3679 \+ 1\.0821 = 1\.5853 \(the maximum rose/);
  await next(figure, 1);
  assert.deepEqual((await figure.locator('.gn__lrow:not(.gn__lhead)').allInnerTexts()).map((t) => clean(t)), ['1 2 2 0.0000 1.3679', '2 3 3 0.3679 1.5853', '3 4 4 0.3679 1.6330']);
  const verdict = clean(await figure.locator('.gn__verdict').innerText());
  assert.match(verdict, /Online: \(m, d\) = \(4, 1\.6330\)\. Three passes .*: \(4, 1\.6330\)\. The same pair/);
  assert.match(verdict, /softmax: 0\.0829 0\.0305 0\.2253 0\.0185 0\.6124 0\.0305/);
  assert.match(verdict, /three-pass softmax 3 reads and 1 write \(4\); online softmax 2 reads and 1 write \(3\)/);
  await context.close();
  assert.deepEqual(problems, [], 'nothing the browser objected to');
});

test('online softmax: 1,000 random logits end at (10.7148, 2.2628) for any chunk size, and without the rescale d = 6.5702 and the first output 0.000057 against 0.000166', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-online-softmax');
  await figure.getByRole('button', { name: '1,000 random (Program 1)' }).click();
  for (const chunk of ['1', '7', '64', '1000']) {
    await figure.getByRole('button', { name: chunk, exact: true }).click();
    await figure.locator('.lec-step__range').fill(await figure.locator('.lec-step__range').getAttribute('max'));
    assert.match(clean(await figure.locator('.gn__verdict').innerText()), /Online: \(m, d\) = \(10\.7148, 2\.2628\)\. Three passes .*: \(10\.7148, 2\.2628\)\. The same pair/, `chunk ${chunk}`);
  }
  await figure.getByRole('button', { name: '64', exact: true }).click();
  await figure.getByLabel('Leave out the rescale (the bug)').check();
  await figure.locator('.lec-step__range').fill('16');
  const verdict = clean(await figure.locator('.gn__verdict').innerText());
  assert.match(verdict, /Online: \(m, d\) = \(10\.7148, 6\.5702\)/);
  assert.match(verdict, /The first output is 0\.000057; the three-pass version gives 0\.000166\./);

  await figure.getByRole('button', { name: '1000, 1001, 1002' }).click();
  await figure.getByLabel('Leave out the rescale (the bug)').uncheck();
  await figure.locator('.lec-step__range').fill(await figure.locator('.lec-step__range').getAttribute('max'));
  assert.match(clean(await figure.locator('.gn__verdict').innerText()), /softmax: 0\.0900 0\.2447 0\.6652.*e\^1000 = Infinity/);
  await context.close();
});

test('ring all-reduce: four ranks end at [10, 100, 1000, 10000] on every rank after six steps, and the reduce-scatter line after step 1 is the lesson\'s', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ring-allreduce');
  const rows = async () => (await figure.locator('.gn__rrow:not(.gn__rhead)').allInnerTexts()).map((t) => clean(t.replace(/sum|copied|\+[\d,]+/g, '')));
  assert.deepEqual(await rows(), ['rank 0 1 10 100 1,000', 'rank 1 2 20 200 2,000', 'rank 2 3 30 300 3,000', 'rank 3 4 40 400 4,000']);
  await next(figure, 1);
  assert.deepEqual(await rows(), ['rank 0 1 10 100 5,000', 'rank 1 3 20 200 2,000', 'rank 2 3 50 300 3,000', 'rank 3 4 40 700 4,000']);
  await next(figure, 2);
  assert.deepEqual(await rows(), ['rank 0 1 100 800 5,000', 'rank 1 3 20 1,000 7,000', 'rank 2 6 50 300 10,000', 'rank 3 10 90 700 4,000']);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /Now each rank owns one chunk that is a finished sum/);
  await next(figure, 3);
  assert.deepEqual(await rows(), [0, 1, 2, 3].map((r) => `rank ${r} 10 100 1,000 10,000`));
  assert.equal(await figure.locator('.gn__cell.is-done').count(), 16);
  assert.match(clean(await figure.locator('.gn__hint').filter({ hasText: 'Each rank has sent' }).innerText()), /Each rank has sent 6 of its 6 numbers/);
  await context.close();
  assert.deepEqual(problems, [], 'nothing the browser objected to');
});

test('ring all-reduce: the cost for 4 ranks is 1.5000 of the gradient, 21.73 GB, 36.2 ms and 339.5 ms; 2 ranks 14.48 GB, 24.1 ms and 226.3 ms', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-ring-allreduce');
  const facts = async () => (await figure.locator('.gn__fact b').allInnerTexts()).map(clean);
  assert.deepEqual(await facts(), ['1.5000', '3', '21.73 GB', '36.2 ms · 339.5 ms']);
  assert.deepEqual((await figure.locator('.gn__table tbody tr').allInnerTexts()).map(clean), ['2 14.48 GB 24.1 ms 226.3 ms', '4 21.73 GB 36.2 ms 339.5 ms', '8 25.35 GB 42.2 ms 396.0 ms', '64 28.51 GB 47.5 ms 445.5 ms']);
  await figure.getByRole('button', { name: '2', exact: true }).click();
  assert.deepEqual(await facts(), ['1.0000', '1', '14.48 GB', '24.1 ms · 226.3 ms']);
  assert.equal(await figure.locator('.lec-step__range').getAttribute('max'), '2', 'two ranks need 2 (2 - 1) = 2 steps');
  await context.close();
});

test('the pieces fit a 360 px phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gn__ring, .gn__log, .gn__tablewrap')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the bits can be flipped from the keyboard', async () => {
  const { context, page } = await open();
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input')].filter((n) => !(n.getAttribute('aria-label') || n.textContent.trim() || (n.labels && n.labels.length))).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-bit-fields');
  const before = clean(await figure.locator('.lec-step__caption').innerText());
  await figure.locator('.gn__man .gn__bit').first().focus();
  await page.keyboard.press('Enter');
  assert.notEqual(clean(await figure.locator('.lec-step__caption').innerText()), before, 'Enter flips the focused bit');
  await context.close();
});
