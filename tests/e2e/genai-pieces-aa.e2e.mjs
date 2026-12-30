// The four pieces of the Agent Orchestration and Multi-Agent Systems track lessons 08, 09, 14 and 15 (the three write rules of a shared board, what a majority of n calls buys, the cost of seven
// orchestration shapes, a planner that spawns planners under a budget). Each is used the way a reader would and must show the numbers its trace computes
// (webapp/src/lib/play/traces/genaiMa{Board,Vote,Shapes,Spawn}.test.js check those against the lessons' own programs). Runs against the built site or a dev server (BASE=...), with the tests' own
// fixture lesson, so it does not depend on what a lesson says today. The pieces must be registered (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-ma-board', 'genai-ma-vote', 'genai-ma-shapes', 'genai-ma-spawn'];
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
const next = async (figure, times) => { for (let i = 0; i < times; i += 1) await figure.getByRole('button', { name: /Next/ }).click(); };

test('the board: a blind write loses the flag when fraud writes first, a field write keeps both, a version check refuses the stale write and the retry keeps both; the recorded runs are the lesson\'s', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ma-board');
  const caption = figure.locator('.lec-step__caption').first();
  const tables = figure.locator('.gaa__table');
  assert.match(clean(await caption.innerText()), /^Order O-77 is on the board at version 0: fraud_flag false, refund_status pending\./);
  await next(figure, 3);
  assert.match(clean(await caption.innerText()), /The billing agent puts its whole copy back as version 2\..* Final board: fraud_flag is back to false\. One change is gone and nothing says so\.$/);
  assert.match(clean(await tables.nth(0).innerText()), /^fraud_flag refund_status version The board false CHANGED approved CHANGED 2 CHANGED Fraud agent holds true pending 0 Billing agent holds false approved 0$/);

  await figure.getByRole('button', { name: 'The billing agent writes first' }).click();
  assert.match(clean(await caption.innerText()), /Final board: refund_status is back to pending\./);
  await figure.getByRole('button', { name: 'Write only the fields the agent owns' }).click();
  await next(figure, 3);
  assert.match(clean(await caption.innerText()), /Final board at version 2: both changes are kept\.$/);
  await figure.getByRole('button', { name: 'Compare the version, retry if it moved' }).click();
  await next(figure, 3);
  assert.match(clean(await caption.innerText()), /^The fraud agent tries to commit against version 0, but the board is at version 1\. The write is refused and nothing on the board changes\.$/);
  await next(figure, 2);
  assert.match(clean(await caption.innerText()), /Final board at version 2: both changes are kept\.$/);

  assert.match(clean(await tables.nth(1).innerText()), /^Rule Flag lost Decision lost Both kept blind 231 of 400 169 of 400 0 fields 0 of 400 0 of 400 400 cas 0 of 400 0 of 400 400$/);
  assert.match(clean(await tables.nth(2).innerText()), /blind 8 2,000 250 175 200 1\.00 cas 1 250 250 0 25 1\.00 cas 2 500 500 0 84 1\.68 cas 4 1,000 1,000 0 248 2\.48 cas 8 2,000 2,000 0 581 2\.90$/);
  assert.match(clean(await tables.nth(3).innerText()), /one row, version check 2 50 80 30 24,000 one row, version check 8 200 611 411 328,800 one row per agent 2 50 50 0 0 one row per agent 8 200 200 0 0$/);
  await figure.getByLabel('Tokens of one think step').fill('1000');
  assert.match(clean(await tables.nth(3).innerText()), /30 30,000.*411 411,000/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the vote: nine calls give 95.1, 91.7, 84.1 and 70.6 percent as questions get more unlike; the lesson\'s measured vote stayed at 70.0', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ma-vote');
  const status = figure.locator('[role="status"]');
  const tables = figure.locator('.gaa__table');
  assert.equal(clean(await status.innerText()), 'Two kinds of question, average 0.753: one call is right 75.3 percent of the time and a majority of 9 is right 70.6 percent. The vote is worse than one call.');
  assert.match(clean(await tables.nth(0).innerText()), /All alike, q = 0\.75 75\.0 84\.4 89\.6 95\.1 95\.1 Mild spread of q \(Beta\(15, 5\), about 0\.09\) 75\.0 83\.1 87\.4 91\.7 91\.7 Wide spread of q \(Beta\(3, 1\), 12\.5% below 0\.5\) 75\.0 80\.0 82\.1 84\.1 84\.1 70% easy at 0\.99, the rest at 0\.20 \(average 0\.753\) 75\.3 73\.1 71\.7 70\.6 70\.6$/);
  assert.match(clean(await tables.nth(1).innerText()), /Independence from the same average \(70\.0%\) 70\.0 78\.4 83\.7 90\.1 Measured majority of n sampled calls 70\.0 69\.9 69\.7 70\.0$/);
  assert.match(clean(await figure.innerText()), /25 were right in all nine samples and 7 in none, so for 32 of them every sample agreed/);
  await figure.getByLabel('Calls in the vote (n, odd)').fill('3');
  assert.match(clean(await status.innerText()), /a majority of 3 is right 73\.1 percent\./);
  await figure.getByLabel('Share of questions that are easy').fill('100');
  assert.match(clean(await status.innerText()), /average 0\.990: one call is right 99\.0 percent of the time and a majority of 3 is right 100\.0 percent\. The vote is better than one call\./);
  await figure.getByRole('button', { name: 'The lesson\'s settings' }).click();
  assert.match(clean(await status.innerText()), /a majority of 9 is right 70\.6 percent\./);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the shapes: at k = 8 fan-out takes 2 levels and the supervisor 17; the supervisor needs 0.9938 per call for 90 percent; the recorded growth is 3.79 for the group chat', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ma-shapes');
  const status = figure.locator('[role="status"]');
  const tables = figure.locator('.gaa__table');
  assert.match(clean(await status.innerText()), /^At k = 8 the fewest levels are 2 \(fan-out \+ aggregate\) and the most are 17 \(supervisor\)\./);
  assert.match(clean(await tables.nth(0).innerText()), /single agent 9 9 856 pipeline 8 8 633 fan-out \+ aggregate 9 2 479 orchestrator-workers 10 3 582 supervisor 17 17 1,531 group chat \+ selector 16 16 1,978 swarm \(handoffs\) 8 8 729$/);
  assert.match(clean(await tables.nth(1).innerText()), /fan-out \+ aggregate 4\.0 0\.914 0\.630 0\.9884 orchestrator-workers 6\.0 0\.904 0\.599 0\.9895 supervisor 34\.0 0\.843 0\.418 0\.9938 group chat \+ selector 32\.0 0\.851 0\.440 0\.9934/);
  assert.match(clean(await tables.nth(2).innerText()), /group chat \+ selector 196 590 x 3\.01 1,978 x 3\.35 7,154 x 3\.62 27,106 x 3\.79/);
  await figure.getByLabel('Subtasks (k)').fill('32');
  assert.match(clean(await tables.nth(0).innerText()), /supervisor 65 65 18,331 group chat \+ selector 64 64 27,106/);
  await figure.getByLabel('Subtasks (k)').fill('5');
  assert.match(clean(await tables.nth(0).innerText()), /single agent 6 6 not counted/);
  await figure.getByRole('button', { name: 'The lesson\'s settings' }).click();
  await figure.getByLabel('Seconds per call (a setting)').fill('5');
  assert.match(clean(await tables.nth(1).innerText()), /fan-out \+ aggregate 10\.0 0\.914 0\.630/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the spawn: 30 calls leave 20 of 256 leaves done; a depth limit of 2 finishes none; sharing the budget answers everything with 21 calls; the lesson\'s rows load', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ma-spawn');
  const status = figure.locator('[role="status"]');
  assert.match(clean(await status.innerText()), /^b = 4, d = 4, at most 30 calls: 30 calls paid, 20 leaves for 256 pieces, 11 refused, 7\.8 percent of the task answered\./);
  assert.match(clean(await figure.locator('.gaa__facts').innerText()), /Calls paid 30.*20 of 256.*Calls refused 11.*0\.078 7\.8%.*0: 1 1: 1 2: 2 3: 6 4: 20$/);
  await figure.getByRole('button', { name: /max_depth=2, b = 4, d = 4/ }).click();
  assert.match(clean(await status.innerText()), /^b = 4, d = 4, no deeper than level 2: 21 calls paid, 0 leaves for 256 pieces, 64 refused, 0\.0 percent of the task answered\. No leaf did any work/);
  await figure.getByRole('button', { name: /max_calls=30 and max_depth=3, b = 4, d = 6/ }).click();
  assert.match(clean(await status.innerText()), /30 calls paid, 0 leaves for 4,096 pieces, 91 refused/);
  await figure.getByRole('button', { name: /no budget, b = 4, d = 6/ }).click();
  assert.match(clean(await status.innerText()), /^b = 4, d = 6, no limit: 5,461 calls/);
  await figure.getByRole('button', { name: /degrade, max_calls=100, b = 4, d = 4/ }).click();
  assert.match(clean(await status.innerText()), /100 calls paid, 74 leaves for 256 pieces, 5 refused, 31\.2 percent/);
  await figure.getByRole('button', { name: /share, total budget 30, b = 4, d = 4/ }).click();
  assert.match(clean(await status.innerText()), /21 calls paid,.*0 refused, 100\.0 percent of the task answered\./);
  assert.equal(await figure.getByLabel('Deepest level the ledger allows').isDisabled(), true);
  assert.match(clean(await figure.locator('.gaa__table').innerText()), /refuse, max_calls=30, b = 4, d = 4 30 20 11 0\.078 degrade, max_calls=30, b = 4, d = 4 30 21 7 0\.094 refuse, max_calls=100, b = 4, d = 4 100 73 9 0\.285 degrade, max_calls=100, b = 4, d = 4 100 74 5 0\.312 share, total budget 30, b = 4, d = 4 21 16 0 1\.000 share, total budget 100, b = 4, d = 4 85 64 0 1\.000$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gaa__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the board can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-ma-board');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^The fraud agent puts its whole copy back as version 1\./);
  await context.close();
});
