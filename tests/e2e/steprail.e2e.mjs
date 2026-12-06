// The step rails across the site: numbered chips coloured by what became of each step (quiz, daily drill, flash cards), and coloured step chips for the
// walkthroughs (a topic guide's scene, the caching lab, the concept demos). Runs against the built site (npm run preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerApiInProcess, launchBrowser, openPage } from './support.mjs';
import practiceContent from '../../api/generated/practice-content.json' with { type: 'json' };
let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

async function open(url, { email = 'reader@example.com', width = 1280, height = 900 } = {}) {
  const { context, page, goto, problems } = await openPage(browser, url, { width, height });
  await answerApiInProcess(context, { email });
  await goto();
  return { context, page, problems };
}
const chips = (page) => page.locator('.stp__chip');
const state = (page, i) => chips(page).nth(i).getAttribute('data-state');

test('a quiz shows a numbered chip for each question: the one you are on, and the ones you have answered', async () => {
  const { context, page } = await open('/practice/quiz/http-caching/');
  await page.locator('.stp__rail').waitFor();
  const total = practiceContent.quizzes['http-caching'].questions.length;
  assert.equal(await chips(page).count(), total);
  assert.equal(await chips(page).nth(0).getAttribute('data-now'), 'true');
  assert.equal(await state(page, 0), 'todo');
  assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'), '1');
  await page.getByRole('radio', { name: 'ETag and If-None-Match' }).check();
  assert.equal(await state(page, 0), 'answered', 'picking an answer fills the chip');
  await page.getByRole('button', { name: 'Next question' }).click();
  assert.equal(await chips(page).nth(1).getAttribute('data-now'), 'true');
  assert.equal(await chips(page).nth(0).getAttribute('data-now'), null);
  // the chips are coloured: the one on is blue and filled, the answered one is violet
  const colours = await page.evaluate(() => [...document.querySelectorAll('.stp__chip')].slice(0, 2).map((c) => getComputedStyle(c).borderTopColor));
  assert.notEqual(colours[0], colours[1], 'answered and current look different');
  await context.close();
});

test('the daily drill marks each question right or wrong on its chip as it is checked', async () => {
  const { context, page } = await open('/practice/drill/');
  await page.locator('.stp__rail').waitFor();
  assert.equal(await chips(page).count(), 5);
  await page.locator('.dr-question input').first().check();
  assert.equal(await state(page, 0), 'answered');
  await page.getByRole('button', { name: 'Check answer' }).click();
  await page.locator('.dr-question.is-checked, .pr-explain').first().waitFor();
  const checked = await state(page, 0);
  assert.ok(checked === 'right' || checked === 'wrong', `checked: ${checked}`);
  await context.close();
});

test('a deck of flash cards is one thin segment for each card, green as each is got', async () => {
  const set = practiceContent.interview.caching;
  const { context, page } = await open('/#__practice@interview/caching', { email: null });
  await page.locator('.pr-qa').first().waitFor();
  await page.getByRole('group', { name: 'How to study this set' }).getByRole('button', { name: 'Flash cards' }).click();
  await page.locator('.cd-card').waitFor();
  assert.equal(await page.locator('.stp__rail--bar').count(), 1, 'a deck is a bar of segments, one for each card');
  assert.equal(await chips(page).count(), set.questions.length);
  assert.equal(await page.locator('.stp__chip[data-state="right"]').count(), 0);
  await page.locator('.cd-card').click();
  await page.locator('.cd-card.is-flipped').waitFor();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelectorAll('.stp__chip[data-state="right"]').length === 1);
  assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'), '1', 'the bar counts the cards got');
  await context.close();
});

test('a topic guide scene colours each step, and the colour follows the step you are on', async () => {
  const { context, page } = await open('/topics/caching/', { email: null });
  await page.locator('.scene__rail').scrollIntoViewIfNeeded();
  const dots = page.locator('.scene__dot');
  assert.ok((await dots.count()) >= 4);
  const border = (i) => dots.nth(i).locator('.scene__dot-n').evaluate((el) => getComputedStyle(el).borderTopColor);
  assert.notEqual(await border(0), await border(1), 'each step has its own colour');
  const colour = () => page.locator('.scene').evaluate((el) => el.style.getPropertyValue('--sc'));
  const first = await colour();
  await page.locator('.scene__nav .scene__btn--primary').click();
  assert.notEqual(await colour(), first, 'the scene takes the colour of the new step');
  assert.equal(await dots.nth(1).getAttribute('data-state'), 'now');
  await context.close();
});

test('the caching lab and the concept demos number their steps in colour too', async () => {
  const lab = await open('/tools/caching-strategies/', { email: null });
  await lab.page.locator('.sd-step').first().waitFor();
  const cols = await lab.page.evaluate(() => [...document.querySelectorAll('.sd-step')].map((b) => b.style.getPropertyValue('--c')));
  assert.ok(new Set(cols).size >= 4, `colours: ${cols}`);
  assert.ok(await lab.page.locator('.sd-step.is-current').count() === 1);
  await lab.context.close();

  const ac = await open('/ai-concepts/', { email: null });
  const demo = ac.page.locator('#transformers');
  await demo.locator('.ac-stepchip').first().waitFor();
  assert.equal(await demo.locator('.ac-stepchip').count(), 7);
  await demo.locator('.ac-stepchip').nth(3).click();
  assert.equal(await demo.locator('.ac-stepchip.is-active').innerText(), '4');
  assert.match(await demo.locator('.ac-result').innerText(), /Feed-forward/);
  assert.equal(await demo.locator('.ac-stepchip.is-done').count(), 3);
  await ac.context.close();
});
