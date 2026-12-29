// The four pieces of the LangChain and LangGraph track lessons 11, 12, 14 and 16 (a crash in step k for a chain and a graph, what a reducer does to writes, what the recursion limit counts, the node that
// runs again on resume). Each is used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genaiLc{Crash,Reducer,Recursion,Resume}.test.js check those against the
// lessons' own printed output). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces must be registered
// (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-lc-crash', 'genai-lc-reducer', 'genai-lc-recursion', 'genai-lc-resume'];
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
const fact = async (figure, label) => clean(await figure.locator('.gu__fact').filter({ has: figure.page().locator('.gu__factlabel', { hasText: label }) }).first().innerText());

test('crash: five steps failing at step 5 make 10 calls on the chain and 6 on the graph; the lab table is 6 to 10 against 6; Program 2 shows its call lists', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-crash');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^A job of 5 steps whose step 5 fails once: the chain makes 10 calls and the graph makes 6\. A job with no failure makes 5\./);
  assert.match(await fact(figure, 'Calls in all: chain'), /10/);
  assert.match(await fact(figure, 'Calls in all: graph'), /6/);
  assert.match(await fact(figure, 'Finished steps done again: chain'), /^Finished steps done again: chain 4/);
  assert.match(await fact(figure, 'Finished steps done again: graph'), /^Finished steps done again: graph 0/);
  const rows = await figure.locator('.gu__table tbody tr').evaluateAll((r) => r.map((x) => [...x.cells].map((c) => c.textContent.trim()).join(' ')));
  assert.deepEqual(rows, ['1 6 6', '2 7 6', '3 8 6', '4 9 6', '5 10 6']);

  await figure.getByLabel('The service fails once at step').fill('2');
  assert.match(clean(await caption.innerText()), /^A job of 5 steps whose step 2 fails once: the chain makes 7 calls and the graph makes 6\./);
  await figure.getByRole('button', { name: 'Program 2: research, draft, publish' }).click();
  assert.match(clean(await caption.innerText()), /^A job of 3 steps whose step 3 fails once: the chain makes 6 calls and the graph makes 4\./);
  assert.match(await fact(figure, 'Finished steps done again: chain'), /chain 2/);
  assert.deepEqual(await figure.locator('.gu__block').first().locator('.gu__chips').nth(1).locator('b').allInnerTexts(), ['research', 'draft', 'publish']);
  assert.deepEqual(await figure.locator('.gu__block').nth(1).locator('.gu__chips').nth(1).locator('b').allInnerTexts(), ['publish']);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('reducer: ten hops give 10 against 1,023, keep-last-20 at 8 hops gives 20, and two parallel writes of 3 and 5 end at 8, an error, 5, 0 and 5', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-reducer');
  const caption = figure.locator('.lec-step__caption').first();
  assert.match(clean(await caption.innerText()), /^After 10 hops with operator\.add: a node that returns only its line leaves 10 entries, a node that returns the whole state leaves 1,023 \(2\^10 - 1\)\./);
  await figure.getByLabel('Hops (nodes in a row)').fill('20');
  assert.match(clean(await caption.innerText()), /leaves 20 entries, a node that returns the whole state leaves 1,048,575 \(2\^20 - 1\)/);
  await figure.getByLabel('Reducer on the list key').selectOption({ label: 'keep the last 20' });
  await figure.getByLabel('Hops (nodes in a row)').fill('8');
  assert.match(clean(await caption.innerText()), /leaves 8 entries, a node that returns the whole state leaves 20\./);
  await figure.getByLabel('Reducer on the list key').selectOption({ label: 'keep the last 5' });
  assert.match(clean(await caption.innerText()), /leaves 5 entries, a node that returns the whole state leaves 5\./);
  await figure.getByLabel('Reducer on the list key').selectOption({ label: 'operator.add (append)' });
  assert.deepEqual(await figure.locator('.gu__table tbody tr td:nth-child(3)').evaluateAll((c) => c.map((x) => x.textContent).slice(0, 10)), ['1', '3', '7', '15', '31', '63', '127', '255', '511', '1,023']);

  const verdict = figure.locator('.gu__verdict');
  assert.match(clean(await verdict.innerText()), /^The key ends at 8\./);
  const pick = (label) => figure.getByLabel('Reducer on the integer key').selectOption({ label });
  await pick('the builtin max');
  assert.match(clean(await verdict.innerText()), /^Building the graph raises ValueError: no signature found for builtin <built-in function max>/);
  await pick('lambda old, new: max(old, new)');
  assert.match(clean(await verdict.innerText()), /^The key ends at 5\./);
  await pick('lambda old, new: min(old, new)');
  assert.match(clean(await verdict.innerText()), /^The key ends at 0\./);
  await pick('lambda old, new: new');
  assert.match(clean(await verdict.innerText()), /^The key ends at 5\./);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('recursion limit: three tool calls need 7 node runs, a limit of 8 finishes and 7 raises; never stopping makes 10,007 runs at the default; a soft landing at 12 ends with 12 or 10 messages', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-recursion');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^3 tool calls then the answer needs 7 node runs \(the agent 4 times, tools 3\)\. With recursion_limit 8 it finishes: the smallest limit that lets it finish is 8\./);
  await figure.getByLabel('recursion_limit').fill('7');
  assert.match(clean(await caption.innerText()), /With recursion_limit 7 it raises GraphRecursionError: the limit must be at least 8/);
  assert.match(await figure.locator('.gu__run--end').innerText(), /GraphRecursionError/);
  const rows = await figure.locator('.gu__table tbody tr').evaluateAll((r) => r.map((x) => [...x.cells].map((c) => c.textContent.trim()).join(' ')));
  assert.deepEqual(rows, ['0 1 2', '1 3 4', '2 5 6', '3 7 8', '5 11 12', '8 17 18']);

  await figure.getByRole('button', { name: 'The agent never stops asking for a tool' }).click();
  await figure.getByRole('button', { name: '10,007 (the default)' }).click();
  assert.match(clean(await caption.innerText()), /^recursion_limit 10007: 10,007 node runs/);
  assert.match(clean(await figure.locator('.gu__runs').innerText()), /^agent 10006 tools 10005 agent 10004/);
  assert.match(clean(await figure.locator('.gu__runs').innerText()), /tools 1 agent 0 GraphRecursionError$/);
  await figure.getByLabel('recursion_limit').fill('12');
  const soft = figure.getByLabel('Soft landing: the agent node reads remaining_steps');
  assert.match(clean(await caption.innerText()), /^recursion_limit 12: 12 node runs \(6 agent, 6 tools\), then GraphRecursionError/);
  await soft.selectOption({ label: 'answers itself when remaining_steps <= 2' });
  assert.match(clean(await caption.innerText()), /finished with 12 messages/);
  await soft.selectOption({ label: 'answers itself when remaining_steps <= 3' });
  assert.match(clean(await caption.innerText()), /after 4 lookups, 9 node runs, and the run finished with 10 messages/);
  await soft.selectOption({ label: 'answers itself when remaining_steps <= 0' });
  assert.match(clean(await caption.innerText()), /then GraphRecursionError/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('resume: one node makes 2 model calls and ends with draft 2, two nodes make 1 and end with draft 1; the node that asks starts twice', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-resume');
  const caption = figure.locator('.lec-step__caption');
  const next = figure.getByRole('button', { name: /Next/ });
  assert.match(clean(await caption.innerText()), /^Before the first call: one node, both,/);
  await next.click();
  assert.match(clean(await caption.innerText()), /^Call 1, invoke\(input, config\): both starts, makes model call 1 \(draft number 1\)/);
  assert.match(await fact(figure, 'What the person was asked'), /'Send this\? draft number 1'/);
  await next.click();
  assert.match(clean(await caption.innerText()), /^Paused\./);
  assert.match(await fact(figure, 'Times the node that asks has started'), /1$/);
  await next.click();
  assert.match(await fact(figure, 'Model calls so far'), /2$/);
  assert.match(await fact(figure, 'Times the node that asks has started'), /2$/);
  assert.match(await fact(figure, 'The draft the state ends with'), /'draft number 2'/);
  assert.match(clean(await figure.locator('.gu__verdict').innerText()), /^One node: model calls = 2\./);

  await figure.getByRole('button', { name: /^Two nodes/ }).click();
  assert.match(await fact(figure, 'Model calls so far'), /1$/);
  assert.match(await fact(figure, 'Times the node that asks has started'), /2$/);
  assert.match(await fact(figure, 'The draft the state ends with'), /'draft number 1'/);
  assert.match(clean(await figure.locator('.gu__verdict').innerText()), /^Two nodes: model calls = 1\./);
  assert.equal(await figure.locator('.gu__event--model').count(), 1);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gu__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the resume steps can be moved with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-lc-resume');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^Paused\./);
  await context.close();
});
