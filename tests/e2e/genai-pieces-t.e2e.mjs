// The four pieces of the LangChain and LangGraph track lessons 07 to 10 (what memory strategies send and what a window forgets, seven tool calls through the tool node, rank fusion with a weight, a
// loop that never stops against the recursion limit). Each is used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genaiLc{Memory,Tools,Fusion,Runaway}.test.js
// check those against the lessons' own programs). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces
// must be registered (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-lc-memory', 'genai-lc-tools', 'genai-lc-fusion', 'genai-lc-runaway'];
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
const fact = async (figure, label) => clean(await figure.locator('.gt__fact').filter({ has: figure.page().locator('.gt__factlabel', { hasText: label }) }).first().innerText());

test('memory: a window of 6 sends 1,944 tokens (28%), everything 7,010, the recorded summary 2,712 (39%); the name is forgotten at 16 messages, kept at 17, and kept at 6 when the first message is pinned (29 tokens)', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-memory');
  const captions = figure.locator('.lec-step__caption');
  assert.match(clean(await captions.nth(0).innerText()), /^Keeping the last 6 messages sends 1,944 tokens over twenty turns, 28% of keeping everything\./);
  assert.match(await fact(figure, 'Sent over twenty turns'), /1,944/);
  assert.match(await fact(figure, 'Messages in storage at the end'), /^Messages in storage at the end 7 /);
  await figure.getByRole('group', { name: 'The lesson ran n =' }).getByRole('button', { name: '12', exact: true }).click();
  assert.match(await fact(figure, 'Sent over twenty turns'), /3,573/);
  assert.match(await fact(figure, 'Messages in storage at the end'), /^Messages in storage at the end 13 /);
  await figure.getByRole('button', { name: 'Keep everything' }).click();
  assert.match(clean(await captions.nth(0).innerText()), /^Keeping everything sends 7,010 tokens over twenty turns: 360 \+ 35 x 190 = 7,010, for 700 tokens of new text\./);
  assert.match(await fact(figure, 'Sent at turn 20'), /683/);
  await figure.getByRole('button', { name: 'Summarise (recorded run)' }).click();
  assert.match(clean(await captions.nth(0).innerText()), /^Summarising at 12 messages \(keep 4\) sent 2,712 tokens over twenty turns, 39% of keeping everything/);
  assert.equal(await figure.locator('.gt__dot').count(), 5);
  assert.match(clean(await figure.locator('.gt__hint', { hasText: 'summariser was called' }).innerText()), /called 4 times, each time over 715, 728, 728, 728 tokens/);

  assert.match(clean(await captions.nth(1).innerText()), /^I do not know your name\. The last call was sent 26 tokens \(the last 6 messages\)\./);
  const lab = figure.getByRole('group', { name: 'The lab ran n =' });
  await lab.getByRole('button', { name: '16', exact: true }).click();
  assert.match(clean(await captions.nth(1).innerText()), /^I do not know your name\. The last call was sent 71 tokens/);
  await lab.getByRole('button', { name: '17', exact: true }).click();
  assert.match(clean(await captions.nth(1).innerText()), /^Your name is Priya\. The last call was sent 77 tokens \(the whole conversation\)\./);
  await lab.getByRole('button', { name: '6', exact: true }).click();
  await figure.getByLabel('Pin the first message and keep the last n - 1').check();
  assert.match(clean(await captions.nth(1).innerText()), /^Your name is Priya\. The last call was sent 29 tokens/);
  assert.equal(await figure.locator('.gt__cell.is-kept').count(), 6);
  assert.equal(await figure.locator('svg[role="img"]').count(), 1);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('tools: the seven calls with their messages; a raising tool ends the run unless a middleware or a ToolException turns it into a message; the user comes from the runtime', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-tools');
  const rows = figure.locator('.gt__table--grid tbody tr');
  assert.equal(await rows.count(), 7);
  assert.match(clean(await rows.nth(0).innerText()), /^1 Its own order order_status\{'order_id': 'A100'\} success/);
  assert.match(clean(await rows.nth(4).innerText()), /RAISED ZeroDivisionError: float division by zero the exception ends the whole run/);
  assert.match(clean(await rows.nth(6).innerText()), /error/);
  const detail = figure.locator('.gt__detail');
  await figure.getByRole('button', { name: '7. A tool that does not exist' }).click();
  assert.match(clean(await detail.innerText()), /Error: shell is not a valid tool, try one of \[divide\]\./);
  await figure.getByRole('button', { name: '4. The older InjectedToolArg marker' }).click();
  assert.match(clean(await detail.innerText()), /user_id: Field required Please fix the error and try again\./);
  await figure.getByRole('button', { name: '5. A function that raises' }).click();
  assert.match(clean(await detail.innerText()), /RAISED ZeroDivisionError: float division by zero/);
  await figure.getByLabel('What happens to a tool that raises (case 5)').selectOption({ label: 'A wrap_tool_call middleware that catches everything' });
  assert.match(clean(await detail.innerText()), /Tool error: ZeroDivisionError: float division by zero/);
  assert.match(clean(await detail.innerText()), /final: 0\.25/);
  await figure.getByLabel('What happens to a tool that raises (case 5)').selectOption({ label: 'A ToolException with handle_tool_error=True' });
  assert.match(clean(await detail.innerText()), /b must not be 0; call again with a non-zero b/);

  await figure.getByRole('button', { name: '2. Another user\'s order' }).click();
  assert.match(clean(await detail.innerText()), /no such order for this user/);
  await figure.getByLabel('The runtime holds this user (from the authenticated session)').selectOption('u2');
  assert.match(clean(await detail.innerText()), /9 gears, pending/);
  const artifact = figure.locator('.gt__table--num tbody tr');
  assert.equal(clean(await artifact.nth(1).innerText()), '113 3,620 11');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('fusion: the lesson\'s four sums at equal weights (0.01613 first), a heavy keyword list puts Vega first (recorded 0.38), a heavy vector list keeps the right one first (recorded 0.69)', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-fusion');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^With keyword weight 0\.5 and vector weight 0\.5 the right document, Orion-backups, is first in the fused list\./);
  const fused = () => figure.locator('.gt__list').nth(2).locator('li').evaluateAll((l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  const first = (await fused())[0];
  assert.match(first, /^1\. Orion-backups \(the right one\) ?vector 0\.00820 \+ keyword 0\.00794 = 0\.01613$/);
  assert.match((await fused())[1], /^2\. Vega-backups ?vector 0\.00781 \+ keyword 0\.00820 = 0\.01601$/);
  assert.match(await fact(figure, 'Recorded recall@1'), /0\.50 against 0\.88 for the vector retriever alone/);
  assert.match(await fact(figure, 'Gap between first and second'), /0\.00012/);

  const slider = figure.getByLabel('Weight of the keyword list (BM25); the vector list gets the rest');
  await slider.fill('9');
  assert.match(clean(await caption.innerText()), /the right document, Orion-backups, is number 2 in the fused list; Vega-backups is first\./);
  assert.match(await fact(figure, 'Recorded recall@1'), /0\.38/);
  await slider.fill('1');
  assert.match(await fact(figure, 'Recorded recall@1'), /0\.69/);
  assert.match(clean(await caption.innerText()), /is first in the fused list\./);
  await slider.fill('3');
  assert.match(await fact(figure, 'Recorded recall@1'), /did not run this weight/);
  assert.equal(await figure.locator('.gt__table--num').count(), 3);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('runaway loop: 4 model calls and 40 tokens at limit 8, 5,000 calls and 50,010,000 tokens at the default 9,999, 54,720 for the lab at 80; the steps are stepped one at a time', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lc-runaway');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^Before the first step\. At recursion_limit 8 the loop would make 4 model calls/);
  assert.match(await fact(figure, 'Tokens sent in all'), /40/);
  const next = figure.getByRole('button', { name: /Next/ });
  await next.click();
  await next.click();
  await next.click();
  assert.match(clean(await caption.innerText()), /^Step 3: model call 2, sent 8 tokens\. Sent so far: 12 tokens\./);
  for (let i = 0; i < 5; i += 1) await next.click();
  assert.match(clean(await caption.innerText()), /That was step 8, the limit\. GraphRecursionError is raised after 4 model calls and 4 tool runs\. The limit is even, so the last requested tool run did happen/);

  await figure.getByRole('group', { name: 'The lesson ran' }).getByRole('button', { name: '9,999', exact: true }).click();
  assert.match(await fact(figure, 'Model calls'), /5,000/);
  assert.match(await fact(figure, 'Tokens sent in all'), /50,010,000/);
  assert.match(clean(await figure.locator('.gt__hint', { hasText: 'Recorded run' }).innerText()), /5,000 model calls took 78\.4 seconds/);
  await figure.getByLabel('What the tool answers').selectOption({ label: 'The lab: lookup answers a paragraph of 70 tokens' });
  await figure.getByRole('group', { name: 'The lesson ran' }).getByRole('button', { name: '80', exact: true }).click();
  assert.match(await fact(figure, 'Tokens sent in all'), /54,720/);
  assert.match(await fact(figure, 'The last call is sent'), /2,733/);
  await figure.getByRole('group', { name: 'The lesson ran' }).getByRole('button', { name: '9', exact: true }).click();
  assert.match(await fact(figure, 'Tool runs'), /^Tool runs 4 /);
  assert.equal(await figure.locator('.gt__table--num tbody tr').count(), 7);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gt__tablewrap, .gt__code')).map((n) => n.className));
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
  const figure = await piece(page, 'genai-lc-runaway');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^Step 2: tool run 1\./);
  await context.close();
});
