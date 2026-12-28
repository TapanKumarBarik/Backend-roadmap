// The four pieces of the AI Agents track lessons 12, 13, 14 and 16 (the critique-pass break-even, the approval gate, the seven patterns on a clock, the prompt cache). Each is used the way a reader
// would and must show the numbers its trace computes (webapp/src/lib/play/traces/genaiAgent{Reflect,Gate,Patterns,Cache}.test.js check those against the lessons' own programs). Runs against
// the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces must be registered (registry.js, blurbs.js,
// pieces.js, mount.js: see reg-R.txt) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-agent-reflect', 'genai-agent-gate', 'genai-agent-patterns', 'genai-agent-cache'];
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
const fact = async (figure, label) => clean(await figure.locator('.gr__fact').filter({ has: figure.page().locator('.gr__factlabel', { hasText: label }) }).first().innerText());
const caption = (figure) => figure.locator('.lec-step__caption').first();

test('critique pass: blind at 80% is 0.738 by the formula and 0.739 simulated and loses; at 50% it is 0.555 and pays; gated at 80% it is 0.850; 95.5% and 5% cannot break even; the recorded run is 3 and 5 of 12', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-reflect');
  assert.match(await caption(figure).innerText(), /^Blind pass at 80% right, fixing 25% and breaking 14%: 0\.738 right by the formula, 0\.739 simulated\. The pass loses\./);
  assert.match(await fact(figure, 'Fix rate needed'), /0\.560/);
  assert.match(await fact(figure, 'Accuracy after, simulated'), /0\.739/);

  await figure.getByRole('button', { name: 'Blind pass, 50% right' }).click();
  assert.match(await caption(figure).innerText(), /0\.555 right by the formula, 0\.555 simulated\. The pass pays\./);
  assert.match(await fact(figure, 'Fix rate needed'), /0\.140/);
  await figure.getByRole('button', { name: 'Gated by an oracle, 80% right' }).click();
  assert.match(await caption(figure).innerText(), /^Gated pass at 80% right, fixing 25%: 0\.850 right by the formula, 0\.850 simulated\./);
  assert.equal(await figure.getByLabel('Right answers the pass breaks (p_break)').isDisabled(), true, 'a gated pass breaks nothing');
  await figure.getByRole('button', { name: 'The lab: 85% right, breaks 12%' }).click();
  assert.match(await fact(figure, 'Fix rate needed'), /0\.680/);

  await figure.getByLabel('Right before the pass').fill('955');
  await figure.getByLabel('Right answers the pass breaks (p_break)').fill('5');
  assert.match(await fact(figure, 'Fix rate needed'), /1\.061.*more than 1/);

  const rows = figure.locator('.gr__table').nth(0).locator('tbody tr');
  assert.match(clean(await rows.nth(2).innerText()), /^K = 3 1\.538 x \+53\.8% 2\.20%$/);
  assert.match(clean(await rows.nth(1).innerText()), /^K = 2 1\.420 x \+42\.0% 7\.84%$/);
  const recorded = figure.locator('.gr__table').nth(1).locator('tbody tr');
  assert.match(clean(await recorded.nth(0).innerText()), /^First answer 4 of 12/);
  assert.match(clean(await recorded.nth(1).innerText()), /^Blind critique pass 3 of 12 1 of 4 0 of 8$/);
  assert.match(clean(await recorded.nth(2).innerText()), /^Oracle-gated repair 5 of 12 0 of 4 1 of 8$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('approval gate: the five turns of the lesson, the denial of 120, three requests to the reviewer and one ledger entry of 100.0; a day is 1,000 / 201 / 135 / 103 asked and 5.56 / 1.12 / 0.75 / 0.57 hours', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-gate');
  assert.match(await caption(figure).innerText(), /^Nothing has run yet\./);
  const next = figure.getByRole('button', { name: /Next/ });
  await next.click();
  assert.match(await caption(figure).innerText(), /^Turn 1 of 5\. The model proposes lookup_order\. The gate's rule says read, so it runs without asking\./);
  await next.click();
  assert.match(await caption(figure).innerText(), /^Turn 2 of 5\. The model proposes refund\. The rule says high, so a person is asked\. The reviewer denies it with a reason: refunds above 100 need a manager; offer at most 100\./);
  assert.match(clean(await figure.locator('.gr__state').innerText()), /^asked the reviewer 1 time\(s\); ledger=\[\]; outbox=0 mail\(s\)$/);
  assert.equal(await figure.locator('.gr__turn.is-future').count(), 3);
  await next.click();
  await next.click();
  await next.click();
  assert.match(await caption(figure).innerText(), /Turn 5 of 5\. The model finishes: refunded 100\.00 and told the customer The reviewer was asked 3 times about the 4 calls/);
  assert.match(clean(await figure.locator('.gr__state').innerText()), /^asked the reviewer 3 time\(s\); ledger=\[\('1042', 100\.0\)\]; outbox=1 mail\(s\)$/);

  assert.match(await figure.locator('.lec-step__caption[role="status"]').first().innerText(), /refund of 80: high\. A person is asked before it runs\./);
  await figure.getByLabel('Refunds above this are high').fill('100');
  assert.match(await figure.locator('.lec-step__caption[role="status"]').first().innerText(), /refund of 80: medium\. It runs without asking\./);
  await figure.getByLabel('Tool').selectOption('delete_account');
  assert.match(await figure.locator('.lec-step__caption[role="status"]').first().innerText(), /delete_account: high\..*no rule for this tool/);

  await figure.getByLabel('Tool').selectOption('refund');
  await figure.getByLabel('Refunds above this are high').fill('50');
  const day = figure.locator('.gr__table tbody tr');
  assert.match(clean(await day.nth(0).innerText()), /^Ask on every call 1,000 100\.0% 5\.56$/);
  assert.match(clean(await day.nth(1).innerText()), /^Ask on every write 201 20\.1% 1\.12$/);
  assert.match(clean(await day.nth(2).innerText()), /^Ask on irreversible calls 135 13\.5% 0\.75$/);
  assert.match(clean(await day.nth(3).innerText()), /^Irreversible, refunds over 50 103 10\.3% 0\.57$/);
  assert.match(await figure.locator('.gr__hint', { hasText: 'Refund calls' }).innerText(), /Refund calls: 53, total 3,215; refunds above 100: 8; .* 665 \(20\.7%\)/);
  await figure.getByLabel('Seconds per review').fill('60');
  assert.match(clean(await figure.locator('.gr__table tbody tr').nth(3).innerText()), /1\.72$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('seven patterns: the single call is 1 call, 27 and 30 tokens, 1.40 s; parallel sections are 4 calls and 2.22 s against 3.86 s in a row; the orchestrator is 5 calls, 138 tokens out and 3.96 s; the table holds all seven', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-patterns');
  assert.match(await caption(figure).innerText(), /^Single call: 1 call, 27 tokens read, 30 written, 1\.40 s on the critical path\./);
  await figure.getByRole('button', { name: 'Parallel sections' }).click();
  assert.match(await caption(figure).innerText(), /^Parallel sections: 4 calls, 108 tokens read, 33 written, 2\.22 s on the critical path, against 3\.86 s one after another\./);
  assert.equal(await figure.locator('.gr__span--crit').count(), 2, 'one check and the draft are on the critical path');
  assert.equal(await figure.locator('.gr__span').count(), 4);
  await figure.getByRole('button', { name: 'Orchestrator-workers' }).click();
  assert.match(await caption(figure).innerText(), /^Orchestrator-workers: 5 calls, 51 tokens read, 138 written, 3\.96 s/);
  const table = figure.locator('.gr__table tbody tr');
  assert.equal(await table.count(), 7);
  assert.match(clean(await table.nth(1).innerText()), /^Prompt chain 3 70 38 3\.16$/);
  assert.match(clean(await table.nth(5).innerText()), /^Evaluator-optimizer 3 192 33 3\.06$/);
  assert.match(clean(await table.nth(6).innerText()), /^Agent loop \(4 turns\) 4 111 16 3\.52$/);
  await figure.getByRole('button', { name: 'Single call' }).click();
  await figure.getByLabel('Seconds a call costs before its first output token').fill('0');
  assert.match(await caption(figure).innerText(), /1 call, 27 tokens read, 30 written, 0\.60 s/);
  await figure.getByRole('button', { name: "Use the lesson's clock" }).click();
  assert.match(await caption(figure).innerText(), /1\.40 s/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('prompt cache: the stable prefix reads 18,945 of 23,784 tokens for 0.00794; a timestamp first reads none and costs 0.03006; reshuffled tools read none; the stamp last reads 18,954; a lower minimum lets the reshuffled list hit', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-cache');
  assert.match(await caption(figure).innerText(), /^Stable prefix: 23,784 tokens sent, 18,945 read from the cache \(79\.7%\), cost 0\.00794 against 0\.02378 for the stable run's prompts with no cache at all\./);
  assert.equal(await figure.locator('.gr__row').count(), 12);
  await figure.getByRole('button', { name: 'Timestamp first' }).click();
  assert.match(await caption(figure).innerText(), /^Timestamp first: 24,048 tokens sent, 0 read from the cache \(0\.0%\), cost 0\.03006/);
  assert.match(await fact(figure, 'Cost'), /0\.03006/);
  await figure.getByRole('button', { name: 'Tools reshuffled' }).click();
  assert.match(await caption(figure).innerText(), /^Tools reshuffled: 23,784 tokens sent, 0 read from the cache \(0\.0%\), cost 0\.02973 against 0\.02378/);
  await figure.getByLabel('Minimum shared prefix, tokens').fill('320');
  assert.doesNotMatch(await caption(figure).innerText(), /0 read from the cache/);
  await figure.getByRole('button', { name: "Use the lesson's numbers" }).click();
  await figure.getByRole('button', { name: 'Timestamp last' }).click();
  assert.match(await caption(figure).innerText(), /^Timestamp last: 24,060 tokens sent, 18,954 read from the cache \(78\.8%\), cost 0\.00828/);
  await figure.getByRole('button', { name: 'Stable prefix' }).click();
  assert.match(await figure.locator('.gr__hint', { hasText: 'under the minimum' }).innerText(), /^2 calls shared something with the call before but under the minimum/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gr__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the approval gate can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-agent-gate');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^Turn 2 of 5\./);
  await context.close();
});
