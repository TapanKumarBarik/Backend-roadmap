// The three pieces of the transformer track set E (the head counts of lesson 08, the sinusoidal table of lesson 10, the rotary embedding of lesson 11). Each is used the way a reader
// would and must show the numbers its trace computes (webapp/src/lib/play/traces/genai{KvHeads,Sinusoid,Rope}.test.js check those against the lessons' own programs run in
// Python). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-kv-heads', 'genai-sinusoid', 'genai-rope'];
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
const fact = (figure, label) => figure.locator('.ge__fact').filter({ has: figure.page().locator('.ge__factlabel', { hasText: new RegExp(`^${label}`) }) }).locator('b').innerText();
const status = (figure) => figure.locator('.lec-step__caption').allInnerTexts();

test('key/value heads: Llama 3 8B costs 131,072 bytes per token and 1.000 GiB at 8,192 tokens with 41,943,040 attention weights per block; 32 heads give 524,288 and 4.000 GiB; 1 head gives 16,384 and 0.125 GiB; GPT-2 small 36,864', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-kv-heads');
  assert.equal(await fact(figure, 'Cache bytes per token'), '131,072');
  assert.equal(await fact(figure, 'Cache for 8,192 tokens'), '1.000 GiB');
  assert.equal(await fact(figure, 'Attention weights in one block'), '41,943,040');
  assert.equal(await fact(figure, 'Removed against one head per query head'), '25,165,824');
  assert.match((await status(figure))[0], /Llama 3 8B: grouped-query attention\. 8 key\/value heads for 32 query heads, so each key\/value head is read by 4 query heads/);

  await figure.getByLabel('Key/value heads').selectOption('32');
  assert.equal(await fact(figure, 'Cache bytes per token'), '524,288');
  assert.equal(await fact(figure, 'Cache for 8,192 tokens'), '4.000 GiB');
  assert.equal(await fact(figure, 'Attention weights in one block'), '67,108,864');
  assert.match((await status(figure))[0], /multi-head attention/);
  await figure.getByLabel('Key/value heads').selectOption('1');
  assert.equal(await fact(figure, 'Cache bytes per token'), '16,384');
  assert.equal(await fact(figure, 'Cache for 8,192 tokens'), '0.125 GiB');
  assert.equal(await fact(figure, 'Attention weights in one block'), '34,603,008');
  assert.match((await status(figure))[0], /multi-query attention/);
  const rows = await figure.locator('.ge__table tbody tr').allInnerTexts();
  assert.equal(rows.length, 6, 'every divisor of 32 is a layout');
  assert.match(rows.find((r) => r.startsWith('1 ')), /MQA/);
  assert.equal(await figure.locator('.ge__table tr.is-now').count(), 1);

  await figure.getByRole('button', { name: 'GPT-2 small' }).click();
  assert.equal(await fact(figure, 'Cache bytes per token'), '36,864');
  assert.equal(await fact(figure, 'Cache for 8,192 tokens'), '0.281 GiB');
  assert.equal(await fact(figure, 'Attention weights in one block'), '2,359,296');

  await figure.getByRole('button', { name: 'Llama 3 8B', exact: true }).click();
  await figure.getByLabel('Query heads').selectOption('16');
  assert.equal(await figure.getByLabel('Key/value heads').inputValue(), '8', 'a key/value count that still divides the query heads is kept');
  await figure.getByLabel('Query heads').selectOption('12');
  assert.equal(await figure.getByLabel('Key/value heads').inputValue(), '6', 'the largest divisor not above the old count');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('sinusoidal table: at d_model 64 the rows 5 apart have dot product 23.503971; at 512 the wavelengths run from 6.28 through 628.3 to 60,611; the lesson check gives 1.2e-14; a picked cell reads sin 0 at position 0', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-sinusoid');
  assert.equal(await figure.locator('canvas').evaluate((c) => [c.width, c.height]).then((a) => a.join('x')), '512x320');
  assert.match((await status(figure)).join(' '), /dot product of the rows at 3 and 8 is 23\.503971; the rows at 0 and 5 give 23\.503971/);
  await figure.getByLabel('Position pos').fill('500');
  assert.match((await status(figure)).join(' '), /rows at 500 and 505 is 23\.503971/, 'the same dot product 500 positions on');
  await figure.getByLabel('Position pos').fill('3');

  await figure.getByLabel('d_model', { exact: true }).fill('6');
  const rows = await figure.locator('.ge__table').first().locator('tbody tr').allInnerTexts();
  assert.deepEqual(rows.map((r) => r.split(/\s+/).filter(Boolean).slice(0, 4).join(' ')), ['0 (first) 6.28 yes', '128 (middle) 628.3 no', '255 (last) 60,611 no']);
  assert.match(await figure.locator('.ge__hint').filter({ hasText: '256 pairs; ' }).innerText(), /256 pairs; 65 of them go round at least once within 64 positions/);

  await figure.getByLabel('d_model', { exact: true }).fill('3');
  await figure.getByRole('button', { name: /Run the lesson/ }).click();
  assert.match(await figure.locator('.ge__hint[role="status"]').innerText(), /d_model = 64, base 10,000: the largest difference over 100 positions × 20 offsets is 1\.2e-14/);

  await figure.locator('canvas').click({ position: { x: 2, y: 2 } });
  assert.match((await status(figure)).join(' '), /Position 0, dimension 0 \(sine of pair 0\): 0\.000\. Pair 0 repeats every 6\.28 positions\./);
  await figure.getByLabel('Base', { exact: true }).fill('0');
  assert.match(await figure.locator('.ge__hint[role="status"]').innerText(), /Not run for these values yet/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('rotary embedding: the hand example scores 0.682000 at (0, 3), (10, 13) and (100, 103) and the added vectors do not; the Llama 3 head gives 4.43793 at 7 apart and 11.95757 when paired the wrong way; the angle table matches part 6', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-rope');
  const line = (re) => figure.locator('.lec-step__caption').filter({ hasText: re });
  for (const name of ['(0, 3)', '(10, 13)', '(100, 103)']) {
    await figure.getByRole('button', { name, exact: true }).click();
    assert.match(await line(/Score/).first().innerText(), /Score 0\.682000\. Offset n − m = 3/);
    assert.match(await line(/Score/).first().innerText(), /Length of the turned query 1\.118034, of the original 1\.118034/);
  }
  assert.match(await figure.locator('.ge__hint', { hasText: 'hand example' }).first().innerText(), /0\.6820 at every position/);
  const added = (await figure.locator('.ge__table').first().locator('tbody tr').allInnerTexts()).map((r) => r.split(/\s+/).join(' '));
  assert.equal(added[0], '(0, 3) 3.397155 -3.744333');
  assert.ok(added[3].includes('3.397155') && added[3].includes('-3.657666'), added[3]);

  await figure.getByRole('button', { name: '(0, 7)', exact: true }).click();
  assert.match(await line(/key at 7/).innerText(), /the score of the query at 0 and the key at 7 is 4\.43793/);
  assert.match(await line(/key at 7/).innerText(), /11\.76874 before, 11\.76874 after/);
  await figure.getByRole('button', { name: '(8000, 8007)', exact: true }).click();
  assert.match(await line(/key at 8,007/).innerText(), /is 4\.43793/);
  await figure.getByRole('button', { name: /Formula on the vectors as they are/ }).click();
  assert.match(await line(/key at 8,007/).innerText(), /is 11\.95757/);
  await figure.getByRole('button', { name: /Formula after pairing/ }).click();
  assert.match(await line(/key at 8,007/).innerText(), /is 4\.43793/);

  await figure.getByLabel('Key position n').fill('8010');
  assert.match(await line(/key at 8,010/).innerText(), /is -?\d+\.\d{5}\./, 'a different offset gives a different score');
  assert.doesNotMatch(await line(/key at 8,010/).innerText(), /is 4\.43793/);

  const angles = figure.locator('.ge__table').last();
  const cells = async (pair) => (await angles.locator('tbody tr', { has: page.locator('th', { hasText: new RegExp(`^${pair}$`) }) }).first().locator('td').allInnerTexts()).map((t) => t.split(/\s+/)[0]);
  assert.deepEqual((await cells(0)).slice(1), ['4095.0000', '8191.0000', '4095.5000', '8191.0000']);
  assert.deepEqual((await cells(63)).slice(1), ['0.4729', '0.9459', '0.4729', '0.4781']);
  assert.match(await line(/pairs turn fully/).innerText(), /46 of 64 pairs turn fully within 4,096 positions; the longest wavelength is 54,410 positions/);
  await figure.getByLabel('Base', { exact: true }).selectOption('3');
  assert.match(await line(/pairs turn fully/).innerText(), /32 of 64 pairs turn fully within 4,096 positions; the longest wavelength is 2,559,196 positions/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a 360 px phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.ge__tablewrap')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, the canvas can be read with the keyboard, and the pieces work with reduced motion', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea, canvas')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-sinusoid');
  await figure.locator('canvas').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  assert.match((await status(figure)).join(' '), /Position 1, dimension 1 \(cosine of pair 0\): 0\.540\./);
  await context.close();
});
