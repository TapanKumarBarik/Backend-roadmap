// The three pieces of lessons 08, 09 and 10 of the training track (the reward-model loss, the toy PPO at a chosen KL coefficient, tabular DPO step by step). Each is used the way a
// reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genai{RewardPairs,KlLeash,DpoTabular}.test.js check those against the lessons' own programs
// run in Python). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-reward-pairs', 'genai-kl-leash', 'genai-dpo-tabular'];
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
/** The value of one of the number boxes ("facts") of a piece, by its label. */
const fact = (figure, label) => figure.locator('.gk__fact', { hasText: label }).locator('b').innerText();
/** One row of one table, its cells joined by spaces. */
const row = async (figure, table, n) => clean(await figure.locator('.gk__table').nth(table).locator('tbody tr').nth(n).innerText());

test('reward pairs: d = 1 is 0.7311 / 0.3133 / -0.2689, d = -6 is 0.0025 / 6.0025 / -0.9975 plain and 0.0522 / 2.9522 / -0.0425 with the slip; the ranking has mean loss 0.167670 with or without +100', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-reward-pairs');
  assert.match(await row(figure, 0, 0), /0\.7311 0\.3133 −0\.2689$/);
  assert.match(await row(figure, 0, 1), /0\.7080 0\.3454 −0\.2499$/);
  await figure.getByRole('button', { name: '−6', exact: true }).click();
  assert.match(await row(figure, 0, 0), /0\.0025 6\.0025 −0\.9975$/);
  assert.match(await row(figure, 0, 1), /0\.0522 2\.9522 −0\.0425$/);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /rejected answer ahead by 6\. .* \(0\.9975\); with the slip assumption it pulls with 0\.0425/);
  await figure.getByRole('button', { name: '12', exact: true }).click();
  assert.match(await row(figure, 0, 1), /0\.9500 0\.0513 −0\.0000$/, 'the slip puts a floor of 0.0513 under the loss');
  await figure.locator('input[type=range]').first().fill('0');
  assert.match(await row(figure, 0, 0), /0\.5000 0\.6931 −0\.5000$/);
  assert.match(await row(figure, 0, 1), /0\.5000 0\.6931 −0\.4500$/);

  assert.equal(await figure.locator('.gk__table').nth(1).locator('tbody tr').count(), 6);
  assert.match(await row(figure, 1, 0), /^A over B 1\.400 0\.802 0\.220$/);
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /Mean loss over the 6 pairs: 0\.167670\. Every pair is in the right order/);
  await figure.getByRole('button', { name: 'Add 100' }).click();
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /0\.167670; with no shift it is 0\.167670\. Every gap is the same/);
  assert.match(await row(figure, 1, 0), /^A over B 1\.400 /);
  await figure.getByRole('button', { name: /Back to the lesson/ }).click();
  await figure.getByLabel('Reward-model score of answer A').fill('0.2');
  assert.equal(await figure.locator('.gk__table tr.is-wrong').count(), 1);
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /Mean loss over the 6 pairs: 0\.376517\. 1 pair is in the wrong order/);
  assert.match(await figure.locator('.gk__hint').last().innerText(), /12 reward-model evaluations .* takes 4\./);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('KL leash: at 150 iterations beta 0, 0.1, 0.5, 2 give exploit 0.003 / 0.997 / 0.633 / 0.044, true reward 1.20 / -0.99 / -0.10 / 0.97; iteration 0 is the reference; the closed form at 0.5 is 0.633, 3.26, -0.09, 2.662', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-kl-leash');
  const facts = async () => [await fact(figure, 'Mass on the exploit'), await fact(figure, 'Mean proxy reward'), await fact(figure, 'Mean true reward'), await fact(figure, 'KL(policy')];
  assert.deepEqual(await facts(), ['0.633', '3.25', '−0.10', '2.657']);
  assert.match(await figure.locator('.gk__hint', { hasText: 'closed-form optimum' }).innerText(), /0\.633 on the exploit, with mean proxy 3\.26, mean true −0\.09 and KL 2\.662/);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /true reward is −0\.10, below the reference's 0\.81/);
  assert.equal(await figure.locator('.gk__resp').count(), 8);
  assert.equal(await figure.locator('.gk__resp.is-exploit .gk__barvalue').innerText(), '0.633');

  await figure.getByRole('button', { name: '0.1', exact: true }).click();
  assert.deepEqual(await facts(), ['0.997', '3.99', '−0.99', '4.572']);
  await figure.getByRole('button', { name: '2', exact: true }).click();
  assert.deepEqual(await facts(), ['0.044', '1.26', '0.97', '0.100']);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /above the reference's 0\.81/);
  await figure.getByRole('button', { name: '0', exact: true }).click();
  assert.deepEqual(await facts(), ['0.003', '2.60', '1.20', '3.163']);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /not a safety result/);
  assert.match(await figure.locator('.gk__hint', { hasText: 'finite optimum' }).innerText(), /no finite optimum/);

  await figure.getByRole('button', { name: '0.5', exact: true }).click();
  await figure.locator('input[type=range]').nth(1).fill('0');
  assert.deepEqual(await facts(), ['0.010', '0.88', '0.81', '0.000']);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^Iteration 0 is the reference policy itself/);
  assert.match(await figure.locator('.gk__fact', { hasText: 'Mass on the exploit' }).locator('small').innerText(), /reference 0\.010/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('tabular DPO: step 1 is loss 0.6931 / 0.388 0.300 0.206 0.106 / 0.6427 from the optimum, step 100 is 0.4623 / 0.1855, step 500 is 0.4447 / 0.0058, step 2000 ends at the optimum with Z = 53.8792 and the constant -1.9934; beta 0.1 is not there yet', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-dpo-tabular');
  const range = figure.locator('.lec-step__range');
  const bars = () => figure.locator('.gk__resp .gk__barvalue').allInnerTexts();
  assert.match(await figure.locator('.gk__steptitle').innerText(), /Start: the policy is the reference/);
  assert.deepEqual(await bars(), ['0.400', '0.300', '0.200', '0.100']);
  assert.equal(await fact(figure, 'DPO loss'), '0.6931');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /loss is 0\.6931 = log 2/);
  await figure.getByRole('button', { name: /Next/ }).click();
  assert.match(await figure.locator('.gk__steptitle').innerText(), /After 1 update$/);
  assert.deepEqual(await bars(), ['0.388', '0.300', '0.206', '0.106']);
  assert.equal(await fact(figure, 'Largest'), '0.6427');
  await range.fill('7');
  assert.match(await figure.locator('.gk__steptitle').innerText(), /After 100 updates/);
  assert.deepEqual(await bars(), ['0.037', '0.105', '0.295', '0.563']);
  assert.equal(await fact(figure, 'DPO loss'), '0.4623');
  assert.equal(await fact(figure, 'Largest'), '0.1855');
  await range.fill('9');
  assert.equal(await fact(figure, 'DPO loss'), '0.4447');
  assert.equal(await fact(figure, 'Largest'), '0.0058');
  await range.fill('11');
  assert.deepEqual(await bars(), ['0.007', '0.041', '0.203', '0.749']);
  assert.equal(await fact(figure, 'Largest'), '0.0000');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /stopped at 0\.4447, not 0/);
  assert.deepEqual(await figure.locator('.gk__table tbody tr td:last-child').allInnerTexts(), ['−1.9934', '−1.9934', '−1.9934', '−1.9934']);
  assert.match(await figure.locator('.gk__hint', { hasText: 'optimum' }).last().innerText(), /Z = 53\.8792\. .* −β·log Z = −1\.9934/);

  await figure.getByRole('button', { name: '0.1', exact: true }).click();
  assert.equal(await fact(figure, 'DPO loss'), '0.4716');
  assert.equal(await fact(figure, 'Largest'), '0.0049');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /not enough to arrive/);
  await figure.getByRole('button', { name: '2', exact: true }).click();
  assert.match(await figure.locator('.gk__hint', { hasText: 'optimum' }).last().innerText(), /Z = 1\.8864/);
  assert.deepEqual(await bars(), ['0.212', '0.262', '0.288', '0.238']);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gk__tablewrap')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('the pieces work with reduced motion, and every control has a name a keyboard user can find', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-dpo-tabular');
  await figure.getByRole('button', { name: '0.5', exact: true }).focus();
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.activeElement?.tagName), 'focus moved on');
  await context.close();
});
