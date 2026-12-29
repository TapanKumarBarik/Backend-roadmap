// The four pieces of the LangChain and LangGraph track lessons 00, 02, 04 and 05 (stacked retries, the message history cut three ways, the repair-loop arithmetic, where a stream stops). Each is
// used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genaiLc{Retry,Trim,Repair,Stream}.test.js check those against the lessons' own programs).
// Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces must be registered
// (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-lc-retry', 'genai-lc-trim', 'genai-lc-repair', 'genai-lc-stream'];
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
const fact = async (figure, label) => clean(await figure.locator('.gs__fact').filter({ has: figure.page().locator('.gs__factlabel', { hasText: label }) }).first().innerText());

test('stacked retries: 3 x 3 x 3 is 27 requests and 453.5 s worst case (Program 2), 36 for Checkpoint 1, one owner is 3; Program 1\'s recorded row is highlighted', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-retry');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^One call that fails every time: 3 x 3 x 3 = 27 HTTP requests in the worst case, and about 453\.5 s of wall time/);
  assert.match(await fact(figure, 'HTTP requests'), /27 3 deliveries x 3 attempts x 3 attempts = 27/);
  assert.match(await fact(figure, 'Worst wall time'), /453\.5 s/);
  assert.match(clean(await figure.locator('tr.is-now').innerText()), /defaults \+ \.with_retry\(3\) \+ worker redelivers 3 times 27 11\.32 s$/);

  await figure.getByRole('button', { name: 'Checkpoint 1: with_retry(4)' }).click();
  assert.match(clean(await caption.innerText()), /^One call that fails every time: 3 x 4 x 3 = 36 HTTP requests in the worst case, and about 615\.5 s/);
  assert.match(clean(await figure.locator('p.gs__hint', { hasText: 'did not run this setting' }).innerText()), /no recorded row/);
  await figure.getByRole('button', { name: /^One owner/ }).click();
  assert.match(clean(await caption.innerText()), /= 3 HTTP requests/);
  assert.match(clean(await figure.locator('tr.is-now').innerText()), /one owner: max_retries=0, worker redelivers 3 times 3 0\.01 s$/);
  await figure.getByRole('button', { name: /^Lab:/ }).click();
  assert.match(clean(await caption.innerText()), /1 x 2 x 2 = 4 HTTP requests/);
  await figure.getByLabel('SDK: attempts per model call (1 + max_retries)').fill('6');
  await figure.getByLabel('Framework: attempts of with_retry (stop_after_attempt)').fill('6');
  await figure.getByLabel('Worker: deliveries of the failed job').fill('6');
  assert.match(clean(await caption.innerText()), /6 x 6 x 6 = 216 HTTP requests/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('message history: the last 2 leave Tool[c2] without its call, 3 is valid by luck, trim_messages with 4 leaves only the system message and with 5 the last turn; a hand-made cut is checked too', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-trim');
  const caption = figure.locator('.lec-step__caption');
  assert.equal(clean(await caption.innerText()), '[System, Tool[c2], AI] | orphans: [c2]');
  assert.equal(await figure.locator('.gs__msg.is-orphan').count(), 1);
  assert.equal(await figure.locator('.gs__msg.is-cut').count(), 6);
  assert.match(clean(await figure.locator('.gs__verdict').innerText()), /Error code: 400 - stand-in: tool message c2 answers no tool call before it\. It names only the first orphan\./);

  await figure.getByLabel('Size of the cut').fill('3');
  assert.equal(clean(await caption.innerText()), '[System, AI[c2], Tool[c2], AI] | orphans: []');
  assert.match(clean(await figure.locator('.gs__hint', { hasText: 'kept part starts' }).innerText()), /starts on an AI message, not on a human question/);
  await figure.getByRole('button', { name: 'trim_messages with a budget of n' }).click();
  assert.equal(clean(await caption.innerText()), '[System, Human, AI[c2], Tool[c2], AI] | orphans: []');
  await figure.getByLabel('Size of the cut').fill('4');
  assert.equal(clean(await caption.innerText()), '[System] | orphans: []');
  assert.match(clean(await figure.innerText()), /Only the system message is left/);
  await figure.getByLabel('Size of the cut').fill('9');
  assert.equal(clean(await caption.innerText()), '[System, Human, AI[c1], Tool[c1], AI, Human, AI[c2], Tool[c2], AI] | orphans: []');

  await figure.getByLabel('Keep message 6: AI[c2]').uncheck();
  assert.equal(clean(await caption.innerText()), '[System, Human, AI[c1], Tool[c1], AI, Human, Tool[c2], AI] | orphans: [c2]');
  assert.match(clean(await figure.locator('.gs__table tbody tr').nth(1).innerText()), /^2 3, \[c2\] 1, none$/);
  assert.match(clean(await figure.locator('.gs__table tbody tr').nth(5).innerText()), /^6 7, \[c1\] 5, none$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('repair loop: 0.35 with five repairs averages 2.642 calls (simulated 2.639) and fails 7.54% (7.46%); 0.95 with one repair fails 0.25%; the lesson\'s twelve rows are recomputed', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-repair');
  const caption = figure.locator('.lec-step__caption');
  assert.equal(clean(await caption.innerText()), 'At p = 0.35 with up to 5 repairs, a request makes 2.642 model calls on average (every call at the same cost) and still fails 7.54% of the time.');
  assert.match(await fact(figure, 'Expected calls'), /2\.642 simulated: 2\.639/);
  assert.match(await fact(figure, 'Failure rate'), /7\.54% simulated: 7\.46%/);
  assert.match(await fact(figure, 'Repair cost that makes'), /1\.83/);
  assert.match(clean(await figure.locator('.gs__table tbody tr.is-now').first().innerText()), /^5 2\.642 2\.639 0\.0754 0\.0746$/);

  await figure.getByRole('button', { name: /p = 0\.95/ }).click();
  await figure.getByLabel('Repairs allowed, R').fill('1');
  assert.match(clean(await caption.innerText()), /^At p = 0\.95 with up to 1 repair, a request makes 1\.050 model calls on average .* fails 0\.25% of the time\./);
  assert.match(await fact(figure, 'Failure rate'), /0\.25% simulated: 0\.24%/);
  await figure.getByRole('button', { name: /p = 0\.35/ }).click();
  await figure.getByLabel('Repairs allowed, R').fill('5');
  await figure.getByLabel('What one repair call costs, in first calls').fill('18');
  assert.match(await fact(figure, 'Expected cost'), /3\.955/);
  assert.equal(await figure.locator('.gs__bill').count(), 9);
  assert.match(clean(await figure.locator('table').last().locator('tr.is-now').innerText()), /0\.35 5 2\.642 2\.639 0\.0754 0\.0746$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('where a stream stops: at 250 ms the parser and the generator have passed on 5 chunks and the two buffering steps none; at 500 ms the counts are 11, 1, 11, 10', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-stream');
  const caption = figure.locator('.lec-step__caption').first();
  const next = figure.getByRole('button', { name: /Next/ });
  assert.match(clean(await caption.innerText()), /^The call starts\./);
  for (let i = 0; i < 5; i += 1) await next.click();
  assert.equal(clean(await caption.innerText()), 'At 250 ms the model has emitted 5 words. Chunks received: parser alone 5, lambda(func) 0, generator 5, lambda(gen function) 0.');
  assert.deepEqual(await figure.locator('.gs__out').evaluateAll((l) => l.map((x) => x.textContent.trim())), ['w0 w1 w2 w3 w4', '(nothing yet)', 'W0 W1 W2 W3 W4', '(nothing yet)']);
  for (let i = 0; i < 5; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /^At 500 ms the model is done and the buffering steps emit at last\. Chunks received: parser alone 11, lambda\(func\) 1, generator 11, lambda\(gen function\) 10\.$/);
  assert.equal((await figure.locator('.gs__out').nth(3).innerText()).trim(), 'W0 W1 W2 W3 W4 W5 W6 W7 W8 W9');
  assert.match(clean(await figure.locator('.gs__table tbody tr').nth(1).innerText()), /^model \| parser \| RunnableLambda\(func\) 1 506 ms 507 ms$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gs__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the stream moments can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-lc-stream');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^At 100 ms the model has emitted 2 words\./);
  await context.close();
});
