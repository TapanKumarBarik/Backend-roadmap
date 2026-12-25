// The three pieces of set J (the power-law fit of lesson 03 of track 04, the compute-budget split of lesson 04, the label mask and loss denominators of lesson 05). Each is used the way
// a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genai{PowerLaw,Budget,SftMask}.test.js check those against the lessons' own programs run in
// Python). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-power-law-fit', 'genai-budget-split', 'genai-sft-label-mask'];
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

const status = (figure) => figure.locator('[role="status"]').first().innerText();
const clean = (s) => s.replace(/\s+/g, ' ').trim();
/** The cells of the row of a table whose first cell starts with `first`. */
const row = async (figure, first) => (await figure.locator('tr').filter({ has: figure.page().locator('th', { hasText: first }) }).first().locator('th, td').allInnerTexts()).map(clean);

test('power-law fit: five real runs predict the sixth as 1.638 (+0.088); all six give exponent 0.120; the constructed data give 0.179 and 1.626 with a floor, and 0.226 on the four smallest runs', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-power-law-fit');
  assert.match(await status(figure), /Fitted on the 5 smallest of 6 runs\. The plain fit has exponent 0\.111; with a floor it has exponent 0\.111 and a floor of 0\.00\./);
  assert.match(await status(figure), /396,544 parameters, measured 1\.550: plain predicts 1\.638 \(\+0\.088\), with a floor 1\.638 \(\+0\.088\)/);
  assert.deepEqual((await row(figure, '396,544')), ['396,544', '1.550', '1.638', '+0.088', '1.638', '+0.088', 'held out']);
  assert.match(await figure.locator('.gj__hint').filter({ hasText: '6,560 to 25,408' }).innerText(), /0\.046; 25,408 to 56,544: 0\.106; 56,544 to 99,968: 0\.176; 99,968 to 223,680: 0\.186; 223,680 to 396,544: 0\.118/);
  await figure.getByLabel('Runs the fit may use, smallest first').fill('6');
  assert.match(await status(figure), /Fitted on all 6 runs\. The plain fit has exponent 0\.120/);
  await figure.getByRole('button', { name: 'Seed 0' }).click();
  assert.deepEqual((await row(figure, 'Plain:')).slice(2), ['7.435', '0.120']);

  await figure.getByRole('button', { name: 'Constructed, with a floor' }).click();
  assert.match(await status(figure), /Fitted on all 7 runs\. The plain fit has exponent 0\.179; with a floor it has exponent 0\.318 and a floor of 1\.59\. At 1e12 parameters the truth is 1\.726: plain predicts 0\.402 \(−1\.324\), with a floor 1\.626/);
  assert.deepEqual(await row(figure, '1e10'), ['1e10', '1.822', '0.915', '−0.907', '1.746', '−0.076']);
  await figure.getByLabel('Runs the fit may use, smallest first').fill('4');
  assert.match(await status(figure), /Fitted on the 4 smallest of 7 runs\. The plain fit has exponent 0\.226; with a floor it has exponent 0\.329 and a floor of 1\.59/);
  assert.equal(await figure.locator('.gj__chart .gj__dot').count(), 4);
  assert.equal(await figure.locator('.gj__chart .gj__ring').count(), 3, 'three runs the fit did not see');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('budget split: 1e22 FLOPs and 9.1B parameters give 183B tokens and loss 2.146; 6B gives 278B and 2.139; at Gopher\'s budget the fitted minimum is 32.2B on 2.98T tokens (1.931) and Chinchilla\'s 70B gives 1.938', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-budget-split');
  assert.match(await status(figure), /With 1\.00e22 FLOPs, a 9\.1B-parameter model gets 183B tokens \(20\.0 per parameter\) and a predicted loss of 2\.146, 0\.007 above the lowest point\./);
  assert.deepEqual(await row(figure, 'K Kaplan'), ['K Kaplan, Table 6', '41.7B', '72.1B', '1.7', '2.164', 'Use this size']);
  assert.deepEqual((await row(figure, '20 D = 20 N')).slice(0, 5), ['20 D = 20 N', '9.1B', '183B', '20.0', '2.146']);
  await figure.getByLabel('Or type N in billions').fill('6');
  assert.match(await status(figure), /a 6\.0B-parameter model gets 278B tokens \(46\.3 per parameter\) and a predicted loss of 2\.139/);
  await figure.getByRole('button', { name: /^Gopher/ }).click();
  await figure.getByRole('button', { name: 'Use the size from Fitted-loss minimum' }).click();
  assert.match(await status(figure), /With 5\.76e23 FLOPs, a 32\.2B-parameter model gets 2\.98T tokens \(92\.6 per parameter\) and a predicted loss of 1\.931, the lowest point of this formula/);
  await figure.getByLabel('Or type N in billions').fill('70');
  assert.match(await status(figure), /a 70\.0B-parameter model gets 1\.37T tokens \(19\.6 per parameter\) and a predicted loss of 1\.938, 0\.007 above the lowest point/);
  assert.equal(await figure.locator('.gj__fact b').nth(2).innerText(), '1.938');
  assert.equal(await figure.locator('.gj__fact b').nth(3).innerText(), '1.40e23', '2 x 70e9 x 1e12 FLOPs to serve');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('label mask: 11 of 27 real tokens carry a label (41%) with the lesson\'s two ids lists; without the end token 9 of 25; with the prompt unmasked 25 of 25; the three averages are 1.200, 1.500, 18.000 and the weights 0.167 and 0.042', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-sft-label-mask');
  assert.match(await status(figure), /^11 of 27 real tokens carry a label \(41%\)\./);
  const code = (await figure.locator('.gj__code').allInnerTexts()).map(clean);
  assert.equal(code[0], 'input_ids: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 4, 5, 6, 2, 10, 11, 12]');
  assert.equal(code[1], 'labels: [-100, -100, -100, -100, -100, -100, -100, -100, -100, 9, 4, 5, 6, 2, 10, 11, 12]');
  assert.equal(code[2], 'input_ids: [0, 13, 14, 15, 16, 11, 8, 17, 11, 12, 0, 0, 0, 0, 0, 0, 0]');
  assert.equal(await figure.locator('.gj__cell.is-scored').count(), 11);
  assert.equal(await figure.locator('.gj__cell.is-ignored').count(), 23);
  assert.deepEqual((await figure.locator('.gj__table td').allInnerTexts()).map(clean), ['1.200', '1.500', '18.000']);
  assert.match(await figure.locator('[role="status"]').nth(1).innerText(), /micro-batch A 0\.167, micro-batch B 0\.042 \(ratio 4 to 1\)/);

  await figure.getByLabel('End the answer with the end token').uncheck();
  assert.match(await status(figure), /^9 of 25 real tokens carry a label \(36%\)/);
  assert.match(await figure.innerText(), /never learns to stop/);
  await figure.getByLabel('End the answer with the end token').check();
  await figure.getByLabel('Set the prompt\'s labels to -100').uncheck();
  assert.match(await status(figure), /^27 of 27 real tokens carry a label \(100%\)/);
  await figure.getByLabel('Set the prompt\'s labels to -100').check();
  await figure.getByLabel('Example 2: Response').fill('Seven is prime .');
  assert.match(await status(figure), /^13 of 29 real tokens carry a label/);
  await figure.getByLabel('Micro-batch A: tokens').fill('12');
  assert.match(await figure.locator('[role="status"]').nth(1).innerText(), /same size/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a 360 px phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gj__tablewrap')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, the charts have a text name, and the pieces work with reduced motion', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  for (const name of ['genai-power-law-fit', 'genai-budget-split']) {
    const figure = await piece(page, name);
    assert.match(await figure.locator('svg.gj__chart').getAttribute('aria-label'), /\w{5,}/, `${name} chart has a text name`);
  }
  await context.close();
});
