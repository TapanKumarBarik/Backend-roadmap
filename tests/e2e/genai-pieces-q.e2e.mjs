// The four pieces of the AI Agents track lessons 06, 07, 08 and 11 (circuit breaker, the loop and its six guards, the plan graph, the retrieval score tuner). Each is used the way a reader would and must
// show the numbers its trace computes (webapp/src/lib/play/traces/genaiAgent{Breaker,Guards,Plan,Memory}.test.js check those against the lessons' own programs). Runs against the built site or a dev server
// (BASE=...), with the tests' own fixture lesson. The pieces must be registered (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-agent-breaker', 'genai-agent-guards', 'genai-agent-plan', 'genai-agent-memory'];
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
const fact = async (figure, label) => clean(await figure.locator('.gq__fact').filter({ has: figure.page().locator('.gq__factlabel', { hasText: label }) }).first().innerText());

test('circuit breaker: the lesson\'s run opens at call 3 and 6 of 12 calls reach the service; lab step 3 (2 failures, 10 s) opens at call 2 and 9 reach it; the outage saves 1,194 worker-seconds', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-breaker');
  assert.match(clean(await figure.locator('[role="status"]').first().innerText()), /^It first opens at call 3; 6 of the 12 calls reach the service and 6 are refused at once; 8\.0 s were spent waiting for timeouts\./);
  assert.equal(await figure.locator('tbody tr').count(), 12);
  assert.match(clean(await figure.locator('tbody tr').nth(6).innerText()), /^7 38\.0 probe let through, it failed \(2\.0 s\) open$/);
  assert.match(clean(await figure.locator('tbody tr').nth(10).innerText()), /^11 68\.0 probe let through, it worked closed$/);
  assert.match(await fact(figure, 'Without a breaker'), /1,200/);
  assert.match(await fact(figure, 'With a breaker'), /6/);
  assert.match(await fact(figure, 'Worker-seconds not spent'), /1,194.*197 turns/);
  await figure.getByRole('button', { name: 'Lab step 3: 2 failures, 10 s' }).click();
  assert.match(clean(await figure.locator('[role="status"]').first().innerText()), /^It first opens at call 2; 9 of the 12 calls reach the service and 3 are refused at once/);
  assert.match(await fact(figure, 'Worker-seconds not spent'), /1,196/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('agent loop: the huge-observations run stops on token_budget after 4 calls and 2,454 tokens; the guard table marks it; the arithmetic shows 0.599, 14 steps and 10,750 tokens', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-guards');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^Before the first turn\./);
  await figure.getByRole('button', { name: 'Huge observations' }).click();
  assert.match(await figure.locator('p[role="status"]').innerText(), /Stop reason: token_budget after 4 tool calls; 2,454 estimated tokens sent in total; 4\.0 s on the fake clock; no answer\./);
  assert.equal(await figure.getByLabel('Token budget', { exact: true }).inputValue(), '1500');
  await figure.locator('.lec-step__range').fill('4');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /Turn 4 of 4\..*The run ends here with the stop reason token_budget\./);
  assert.match(clean(await figure.locator('tr[data-guard="token_budget"]').innerText()), /FIRES: the run ends$/);
  assert.match(clean(await figure.locator('tr[data-guard="time_budget"]').innerText()), /not checked$/);
  await figure.getByRole('button', { name: 'Slow steps' }).click();
  assert.match(await figure.locator('p[role="status"]').innerText(), /Stop reason: time_budget after 3 tool calls; 93 estimated tokens sent in total; 36\.0 s/);
  await figure.getByRole('button', { name: 'Patient: three empty searches, then the fact' }).click();
  assert.match(await figure.locator('p[role="status"]').innerText(), /Stop reason: no_progress after 3 tool calls/);
  await figure.getByLabel('Same-shaped results in a row').fill('4');
  assert.match(await figure.locator('p[role="status"]').innerText(), /Stop reason: final_answer after 4 tool calls.*Found it after 4 searches\./);
  assert.match(await fact(figure, 'All n steps right'), /0\.599/);
  assert.match(await fact(figure, 'More likely wrong'), /14 steps/);
  assert.match(await fact(figure, 'Tokens sent by n steps'), /10,750/);
  assert.match(await fact(figure, 'Steps the budget buys'), /14 steps.*21,750/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('plan graph: 26 s one at a time, 18 s wave by wave, 15 s on t3 -> t6 -> t5; with t6 at 2 s the path is t2 -> t4 -> t5 at 12 s', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-plan');
  assert.match(clean(await figure.locator('[role="status"]').innerText()), /^Critical path t3 -> t6 -> t5: 15 s\. Wave by wave: 18 s\. One at a time: 26 s\./);
  assert.match(await fact(figure, 'One at a time'), /26 s/);
  assert.match(await fact(figure, 'Wave by wave'), /18 s 6 \+ 7 \+ 5/);
  assert.match(await fact(figure, 'Critical path'), /15 s t3 -> t6 -> t5 = 3 \+ 7 \+ 5/);
  assert.match(await fact(figure, 'What the barrier'), /3 s/);
  assert.equal(await figure.locator('.gq__wave').count(), 3);
  assert.equal(await figure.locator('.gq__task--crit').count(), 3);
  await figure.getByRole('button', { name: 'Lab step 2: t6 takes 2 s' }).click();
  assert.match(clean(await figure.locator('[role="status"]').innerText()), /^Critical path t2 -> t4 -> t5: 12 s\. Wave by wave: 13 s/);
  await figure.getByRole('button', { name: 'Halve t4' }).click();
  assert.match(clean(await figure.locator('[role="status"]').innerText()), /^Critical path t3 -> t6 -> t5: 15 s\./, 'halving t4 changes nothing');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('retrieval tuner: the peanut allergy ranks 3 of 8 with weights 1, 1, 1, 6 of 8 by relevance only and 1 of 8 with importance doubled; without the namespace Liam\'s dog is first', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-memory');
  assert.match(clean(await figure.locator('[role="status"]').innerText()), /the peanut allergy ranks 3 of 8\./);
  assert.match(await fact(figure, 'Rank of the memory'), /3 of 8/);
  assert.match(clean(await figure.locator('tbody tr').first().innerText()), /^1 Maya now eats fish but no other meat\. maya, 24 h old .*0\.54 0\.80 0\.89 0\.6 2\.29$/);
  await figure.getByRole('button', { name: '(1, 0, 0)' }).click();
  assert.match(await fact(figure, 'Rank of the memory'), /6 of 8/);
  await figure.getByRole('button', { name: '(1, 0, 2)' }).click();
  assert.match(await fact(figure, 'Rank of the memory'), /1 of 8/);
  await figure.getByRole('button', { name: 'What is the name of my dog? (asked as Maya)' }).click();
  await figure.getByRole('button', { name: '(1, 0, 0)' }).click();
  assert.match(await fact(figure, 'Top hit'), /1\.00.*Maya's dog is called Biscuit/);
  await figure.getByLabel("Search only Maya's memories (the namespace filter)").uncheck();
  assert.match(await fact(figure, 'Top hit'), /1\.00.*Liam's dog is called Max/);
  assert.equal(await figure.locator('tbody tr.gq__rank').count(), 11);
  await figure.getByRole('button', { name: 'Does Maya eat meat?' }).click();
  await figure.getByLabel("Search only Maya's memories (the namespace filter)").check();
  await figure.getByLabel('Memory', { exact: true }).selectOption('4');
  await figure.getByLabel('Importance, 1 to 10').fill('7');
  await figure.getByLabel('Recency decay per hour').selectOption('1');
  await figure.getByRole('button', { name: '(1, 1, 1)' }).click();
  assert.match(await fact(figure, 'Top hit'), /Maya was vegetarian last year\./);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gq__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the loop can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-agent-guards');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^Turn 2 of 3\./);
  await context.close();
});
