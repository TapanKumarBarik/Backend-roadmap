// The four GenAI foundations pieces (word vectors, attention for one word, one transformer block, the next-token cuts). Each is used the way a reader would and must show
// the numbers its trace computes (webapp/src/lib/play/traces/genai*.test.js checks those against numpy). Runs against the built site or a dev server (BASE=...), with the
// tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-word-vectors', 'genai-attention-map', 'genai-block-steps', 'genai-next-token'];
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

test('word vectors: king - man + woman is queen with 8 directions and not with 2; London - England + France is Rome at 8 and Paris at 16', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-word-vectors');
  assert.equal(await figure.locator('.gn__dot').count(), 24, 'twenty-four words on the map');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /With 8 directions, king . man \+ woman lands nearest to queen: the expected word\./);
  assert.equal((await figure.locator('.gn__resword').first().innerText()), 'queen');
  assert.match(await figure.locator('.gn__resnum').first().innerText(), /^0\.9664$/);
  await figure.getByRole('group', { name: 'Directions used in the sum' }).getByRole('button', { name: '2', exact: true }).click();
  assert.match(await figure.locator('.lec-step__caption').innerText(), /With 2 directions.*nearest to crown, not queen/);
  await figure.getByRole('button', { name: 'london − england + france' }).click();
  await figure.getByRole('group', { name: 'Directions used in the sum' }).getByRole('button', { name: '8', exact: true }).click();
  assert.match(await figure.locator('.lec-step__caption').innerText(), /nearest to rome, not paris \(paris is number 2\)/);
  await figure.getByRole('group', { name: 'Directions used in the sum' }).getByRole('button', { name: '16', exact: true }).click();
  assert.match(await figure.locator('.lec-step__caption').innerText(), /nearest to paris: the expected word/);
  assert.match(await figure.getByRole('button', { name: /k = 8/ }).innerText(), /5 of 6/);
  assert.match(await figure.getByRole('button', { name: /k = 16/ }).innerText(), /6 of 6/);
  await figure.getByRole('button', { name: '1 and 2' }).click();
  assert.equal(await figure.locator('.gn__dot').count(), 24);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('attention: "it" gives 0.6078 to "mouse" and the weighted sum is [0.136, 0.608, 0.061]; clicking "The" gives "cat" 0.6852', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-attention-map');
  const row = (word) => figure.locator('.gn__row', { has: page.locator('.gn__w', { hasText: new RegExp(`^${word}$`) }) });
  assert.match(await row('mouse').innerText(), /0×2 \+ 0×0 \+ 3×2 \+ \(-3\)×0\s+6\s+3/);
  await figure.getByRole('button', { name: 'Softmax' }).click();
  assert.match(await row('mouse').innerText(), /0\.6078/);
  assert.match(await figure.locator('.gn__hint.gn__mono').last().innerText(), /Total of the e-powers: 33\.0489/);
  await figure.getByRole('button', { name: 'Weighted sum' }).click();
  assert.match(await figure.locator('.gn__total').innerText(), /\[0\.136, 0\.608, 0\.061\]/);
  await figure.getByRole('button', { name: 'The', exact: true }).click();
  assert.match(await row('cat').innerText(), /0\.6852/);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /most of it comes from "cat"/);
  await figure.getByRole('button', { name: /query, key and value tables/ }).click();
  assert.equal(await figure.locator('.gn__matrix').count(), 3);
  await context.close();
});

test('the transformer block: 7 steps, (4, 8) tensors, 872 parameters for the toy and 7,087,872 for GPT-2 small', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-block-steps');
  assert.match(await figure.locator('.gn__steptitle').innerText(), /0\. The four tokens/);
  for (let i = 0; i < 3; i += 1) await figure.getByRole('button', { name: /Next/ }).click();
  assert.match(await figure.locator('.gn__steptitle').innerText(), /3\. Self-attention, 2 heads/);
  const cells = figure.locator('.gn__fig').first().locator('td');
  assert.equal(await cells.count(), 16, 'a 4 by 4 table of weights');
  assert.equal(await cells.first().innerText(), '1.00', 'the first word sees only itself under the causal mask');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /0\.06, 0\.14, 0\.12, 0\.68/);
  await figure.getByRole('button', { name: /Every word/ }).click();
  assert.equal(await figure.locator('.gn__fig').first().locator('td').first().innerText(), '0.06', 'without the mask the first word looks at all four');
  for (let i = 0; i < 3; i += 1) await figure.getByRole('button', { name: /Next/ }).click();
  assert.match(await figure.locator('.gn__steptitle').innerText(), /6\. Add again/);
  assert.equal(await figure.locator('.gn__fig td').count(), 32, 'the output is 4 by 8');
  assert.match(await figure.locator('.gn__prow.is-total').innerText(), /872/);
  await figure.getByRole('button', { name: 'GPT-2 small' }).click();
  assert.match(await figure.locator('.gn__prow.is-total').innerText(), /7,087,872/);
  assert.match(await figure.locator('.gn__params + .lec-step__caption').innerText(), /124,439,808/);
  await figure.getByLabel('heads').fill('7');
  assert.match(await figure.locator('.gn__params + .lec-step__caption').innerText(), /does not divide by 7/);
  assert.match(await figure.locator('.gn__prow.is-total').innerText(), /7,087,872/, 'heads are not in the count');
  await context.close();
});

test('next token: top-p 0.9 keeps 4 tokens renormalised to 43.1, 28.9, 19.4, 8.7 per cent; 1000 draws never land on a cut token and are the same every time for a seed', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-next-token');
  assert.equal(await figure.locator('.gn__ntrow').count(), 8);
  assert.match(await figure.locator('.gn__ntrow').first().innerText(), /the\s+39\.3%\s+39\.3%/);
  await figure.locator('input[type=range]').nth(2).fill('0.9');
  assert.deepEqual(await figure.locator('.gn__ntrow:not(.is-cut) .gn__strong').allInnerTexts(), ['43.1%', '28.9%', '19.4%', '8.7%']);
  assert.equal(await figure.locator('.gn__ntrow.is-cut').count(), 4);
  await figure.getByRole('button', { name: 'Draw 1000 tokens' }).click();
  const counts = (await figure.locator('.gn__col small b').allInnerTexts()).map(Number);
  assert.deepEqual(counts, [450, 290, 176, 84, 0, 0, 0, 0], 'seed 1, as the Python copy of the generator gives');
  assert.equal(counts.reduce((a, b) => a + b, 0), 1000);
  await figure.locator('input[type=range]').nth(0).fill('0');
  assert.deepEqual(await figure.locator('.gn__ntrow:not(.is-cut) .gn__strong').allInnerTexts(), ['100.0%']);
  await figure.locator('input[type=range]').nth(0).fill('1');
  await figure.locator('input[type=range]').nth(2).fill('1');
  await figure.locator('input[type=range]').nth(1).fill('3');
  assert.deepEqual(await figure.locator('.gn__ntrow:not(.is-cut) .gn__strong').allInnerTexts(), ['47.2%', '31.6%', '21.2%']);
  await context.close();
});

test('the GenAI pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(390);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 390, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gn__mwrap, .gn__matrix')).length);
    assert.equal(overflow, 0, `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('the pieces work with reduced motion and the buttons have names a keyboard user can find', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  await context.close();
});
