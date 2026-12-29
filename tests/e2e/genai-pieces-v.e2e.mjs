// The four pieces of the OpenAI and model landscape track lessons 03, 05, 16 and 17 (the wait and the bytes of a stream, the output limit against hidden reasoning tokens, a token bucket stepped
// request by request, a router that filters before it prices). Each is used the way a reader would and must show the numbers its trace computes
// (webapp/src/lib/play/traces/genaiApi{Stream,Budget,Bucket,Route}.test.js check those against the lessons' own programs).
// Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces must be registered
// (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-api-budget', 'genai-api-stream', 'genai-api-route', 'genai-api-bucket'];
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
const fact = async (figure, label) => clean(await figure.locator('.gv__fact').filter({ has: figure.page().locator('.gv__factlabel', { hasText: label }) }).first().innerText());

test('output limit: 940 tokens billed for medium and easy at 2,000; high at 1,000 is EMPTY and billed 1,000; 920 is cut at 20 of 40 words and 940 is the first whole answer', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-api-budget');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^Effort medium, easy task, limit 2,000: the whole answer\. The task needs 900 hidden tokens; 900 were spent\. Billed output 940 tokens, finish_reason stop\./);
  assert.match(await fact(figure, 'Smallest limit'), /940 900 hidden \+ 40 visible/);

  await figure.getByRole('button', { name: /^high, easy, limit 1,000/ }).click();
  assert.match(clean(await caption.innerText()), /^Effort high, easy task, limit 1,000: an EMPTY answer, no visible word\. The task needs 2,400 hidden tokens; 1,000 were spent\. Billed output 1,000 tokens, finish_reason length\./);
  assert.match(clean(await figure.locator('tr.is-now').innerText()), /high, easy, limit 1,000 EMPTY 1,000 1,000 0$/);
  await figure.getByRole('button', { name: /^medium, easy, limit 920/ }).click();
  assert.match(clean(await caption.innerText()), /a cut answer, 20 of 40 words\./);
  assert.match(await fact(figure, 'Billed output tokens'), /^Billed output tokens 920 /);
  await figure.getByRole('button', { name: /^medium, hard, limit 2,000/ }).click();
  assert.match(clean(await caption.innerText()), /^Effort medium, hard task, limit 2,000: an EMPTY answer/);
  assert.match(await fact(figure, 'Hidden tokens the task needs'), /^Hidden tokens the task needs 3,600 /);
  await figure.getByLabel('Output limit (max_completion_tokens)').fill('3640');
  assert.match(clean(await caption.innerText()), /^Effort medium, hard task, limit 3,640: the whole answer\./);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('stream: 200 tokens at 20 per second is 10.30 s without streaming and 0.35 s to the first word, in 29,290 bytes against 1,043; 50 at 80 and 800 at 20 are the lesson\'s other rows', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-api-stream');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^200 tokens at 20 per second: without streaming the reader waits 10\.30 s for anything; with streaming the first word is there after 0\.35 s, and the whole answer still arrives at 10\.30 s\. The same words are 29,290 bytes streamed against 1,043 bytes in one response: 28\.1 times as many, 146 bytes per token\./);
  assert.match(await fact(figure, 'First word, with streaming'), /0\.35 s/);
  assert.match(clean(await figure.locator('table').first().locator('tr.is-now').innerText()), /200 tokens at 20 per second 10\.30 s 0\.35 s 10\.30 s$/);
  await figure.getByRole('button', { name: '50 tokens at 80 per second' }).click();
  assert.match(clean(await caption.innerText()), /waits 0\.93 s for anything; with streaming the first word is there after 0\.31 s.*7,290 bytes streamed against 343 bytes in one response: 21\.3 times/);
  await figure.getByRole('button', { name: '800 tokens at 20 per second' }).click();
  assert.match(await fact(figure, 'Bytes streamed'), /^Bytes streamed 117,490 147 bytes per token$/);
  assert.match(await fact(figure, 'Bytes in one response'), /^Bytes in one response 4,043 /);
  await figure.getByLabel('Prefill delay before the first token').fill('0');
  assert.match(clean(await caption.innerText()), /^800 tokens at 20 per second: without streaming the reader waits 40\.00 s/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('router: the agent step goes to hosted-medium, the long private note is refused, the summary goes to hosted-small and typing 200,000 input tokens leaves no model', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-api-route');
  const verdict = figure.locator('.gv__verdict');
  assert.match(clean(await verdict.innerText()), /^hosted-medium is chosen: 2 of 4 models are eligible and it is the cheapest of them, \$0\.003800 for this request\./);
  assert.deepEqual(await figure.locator('.gv__grid tbody tr').evaluateAll((rows) => rows.map((r) => r.lastElementChild.textContent.trim())), ['removed', 'removed', 'chosen', 'eligible']);
  await figure.getByRole('button', { name: 'private note, long' }).click();
  assert.match(clean(await verdict.innerText()), /^REFUSE: no model satisfies the constraints\./);
  assert.match(clean(await figure.locator('.gv__whyitem').first().innerText()), /^local-small.*the request needs 30,500 tokens and the context holds 8,000/);
  await figure.getByRole('button', { name: 'long document summary' }).click();
  assert.match(clean(await verdict.innerText()), /^hosted-small is chosen: 3 of 4 models are eligible and it is the cheapest of them, \$0\.006320/);
  await figure.getByLabel('Input tokens').fill('200000');
  assert.match(clean(await verdict.innerText()), /^REFUSE/);
  await figure.getByLabel('Input tokens').fill('300');
  await figure.getByLabel('Output tokens').fill('5');
  assert.match(clean(await verdict.innerText()), /^local-small is chosen: 4 of 4 models are eligible/);
  await figure.getByLabel('The note is private (only the local model may see it)').check();
  assert.match(clean(await verdict.innerText()), /^local-small is chosen: it is the only eligible model/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('token bucket: a bucket of 60 takes the whole burst, a bucket of 1 refuses nine of ten, and the refill table accepts 7 of 11', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-api-bucket');
  const caption = figure.locator('.lec-step__caption').first();
  const next = figure.getByRole('button', { name: /Next/ });
  assert.match(clean(await caption.innerText()), /^The bucket starts full: 60 of 60\./);
  for (let i = 0; i < 2; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /^Request 2 at t = 0\.05 s: after the refill the bucket holds 59\.05 of 60; a request needs 1, so it is accepted, and the level is now 58\.05\./);
  for (let i = 0; i < 8; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /That is all 10 requests: 10 accepted and 0 rejected\.$/);

  await figure.getByRole('button', { name: 'one second (1)' }).click();
  for (let i = 0; i < 10; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /^Request 10 at t = 0\.45 s: after the refill the bucket holds 0\.45 of 1;.*That is all 10 requests: 1 accepted and 9 rejected\.$/);
  assert.match(clean(await figure.locator('.gv__table td.is-now').innerText()), /^1 of 10$/);

  await figure.getByRole('button', { name: /^The refill table/ }).click();
  for (let i = 0; i < 8; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /^Request 8 at t = 1\.00 s: after the refill the bucket holds 1\.00 of 5; a request needs 1, so it is accepted, and the level is now 0\.00\./);
  for (let i = 0; i < 3; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /That is all 11 requests: 7 accepted and 4 rejected\.$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gv__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the bucket can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-api-bucket');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^Request 2 at t = 0\.05 s/);
  await context.close();
});
