// The four pieces of the Agent Orchestration and Multi-Agent Systems track lessons 00, 02, 03 and 05 (the arithmetic of a chain of agents, a fan-out with a straggler, a supervisor loop and its guard, the
// cost of a conversation under a swarm and under a supervisor). Each is used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genaiMa{Chain,Waves,PingPong,
// Handoff}.test.js check those against the lessons' own programs). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says
// today. The pieces must be registered (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-ma-chain', 'genai-ma-waves', 'genai-ma-pingpong', 'genai-ma-handoff'];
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

test('the chain: five stages at 0.92 and four handoffs at 0.95 work 0.5368 of the time, so one agent at 0.80 is better; perfect specialists at eight stages cap at 0.6983; the tables are the lesson\'s', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ma-chain');
  const caption = figure.locator('[role="status"]');
  assert.equal(clean(await caption.innerText()), '5 stages at 0.92 with 4 handoffs at 0.95: the whole chain works 0.5368 of the time. One agent at 0.80 is the better bet.');
  const tables = figure.locator('.gz__table');
  assert.match(clean(await tables.nth(0).innerText()), /^Stages Closed form Recorded simulation 1 0\.9200 0\.9195 2 0\.8041 0\.8038 3 0\.7028 0\.7034 4 0\.6142 - 5 0\.5368 0\.5376 6 0\.4692 - 7 0\.4101 - 8 0\.3584 0\.3576$/);
  assert.equal(clean(await tables.nth(1).innerText()), 'Stages c = 1.00 c = 0.98 c = 0.95 c = 0.90 2 0.8944 0.9035 0.9177 0.9428 3 0.9283 0.9409 0.9606 0.9959 5 0.9564 0.9719 0.9964 impossible 8 0.9725 0.9898 impossible impossible');
  assert.match(clean(await tables.nth(2).innerText()), /never \(v = 0\.0\) 0\.9200 0\.5368 0\.5 of the time 0\.9568 0\.6531 0\.9 of the time 0\.9862 0\.7600$/);

  await figure.getByLabel('Stages in the chain').fill('3');
  assert.match(clean(await caption.innerText()), /^3 stages at 0\.92 with 2 handoffs at 0\.95: the whole chain works 0\.7028 of the time\. One agent at 0\.80 is the better bet\.$/);
  await figure.getByLabel('p, one stage does its part correctly').fill('100');
  await figure.getByLabel('Stages in the chain').fill('2');
  assert.match(clean(await caption.innerText()), /^2 stages at 1\.00 with 1 handoff at 0\.95: the whole chain works 0\.9500 of the time\. That beats one agent at 0\.80\.$/);
  await figure.getByLabel('p, one stage does its part correctly').fill('92');
  await figure.getByLabel('Stages in the chain').fill('3');
  await figure.getByRole('button', { name: /Perfect specialists/ }).click();
  assert.equal(clean(await caption.innerText()), '8 stages at 1.00 with 7 handoffs at 0.95: the whole chain works 0.6983 of the time. One agent at 0.80 is the better bet.');
  assert.match(clean(await figure.innerText()), /Even with perfect specialists 8 stages cap the chain at c\^7 = 0\.6983/);
  await figure.getByLabel('One agent that does the whole job correctly').fill('60');
  assert.match(clean(await tables.nth(1).innerText()), /^Stages c = 1\.00 c = 0\.98 c = 0\.95 c = 0\.90 2 0\.7746 /);
  await figure.getByLabel('p, one stage does its part correctly').fill('90');
  assert.match(clean(await tables.nth(0).innerText()), /1 0\.9000 - 2 /, 'the recorded simulation is shown only at the lesson\'s p and c');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the waves: four in flight end at 443 ms with the straggler; sixteen in flight wait 400 ms; a quorum of 14 ends at 58 ms and leaves two results out; the recorded run sits beside it', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ma-waves');
  const caption = figure.locator('[role="status"]');
  assert.equal(clean(await caption.innerText()), '4 in flight, 4 waves, waiting for all 16: the fan-out ends at 443 ms. The slowest worker ends it: worker 5 takes 400 ms and waited 43 ms for a slot, so more slots cannot make the wall time shorter than 400 ms.');
  const tables = figure.locator('.gz__table');
  assert.match(clean(await tables.nth(0).innerText()), /5 400\.0 4 43\.1 443\.1 finished/);
  assert.equal(clean(await tables.nth(1).innerText()), 'In flight Waves All: computed All: recorded Quorum 14: computed Quorum 14: recorded 1 16 1118 1231 1015 1153 2 8 584 746 525 697 4 4 443 484 229 373 8 2 400 436 103 157 16 1 400 434 58 81');
  assert.match(clean(await figure.locator('.gz__list').innerText()), /ceil\(16 \/ 4\) = 4 waves 443 ms, a wait 2\.5 times shorter .* 1118 ms: one agent doing the parts in turn/);

  await figure.getByLabel('Workers in flight at once (the limit)').fill('16');
  assert.match(clean(await caption.innerText()), /^16 in flight, 1 wave, waiting for all 16: the fan-out ends at 400 ms\./);
  await figure.getByRole('button', { name: 'Quorum: 14 of 16' }).click();
  assert.equal(clean(await caption.innerText()), '16 in flight, 1 wave, waiting for 14 of 16: the fan-out ends at 58 ms. 2 results are missing from the answer, and the report has to say so.');
  assert.match(clean(await tables.nth(0).innerText()), /5 400\.0 6 0\.0 58\.4 cut off/);
  assert.equal(await figure.locator('.gz__bar--cut').count(), 2, 'two hatched bars');
  await figure.getByLabel('Results to wait for (16 is all)').fill('16');
  await figure.getByLabel('Workers in flight at once (the limit)').fill('1');
  assert.match(clean(await caption.innerText()), /^1 in flight, 16 waves, waiting for all 16: the fan-out ends at 1118 ms\./);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the supervisor loop: 25 node runs with 13 supervisor decisions and the recursion error; the guarded one ends in 8 after counting the pair twice', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ma-pingpong');
  const caption = figure.locator('.lec-step__caption').first();
  assert.match(clean(await caption.innerText()), /^Nothing has run\. The recursion limit is 25/);
  await next(figure, 3);
  assert.equal(clean(await caption.innerText()), 'Node run 3: supervisor: route to compliance.');
  await next(figure, 22);
  assert.match(clean(await caption.innerText()), /^Node run 25: supervisor: route to billing\. GraphRecursionError: the recursion limit of 25 was reached without hitting a stop condition\. 13 supervisor decisions, 6 billing and 6 compliance runs/);
  assert.match(clean(await caption.innerText()), /The default limit of the installed langgraph is 10,007, about 400 times this run/);
  assert.match(clean(await figure.locator('.gz__fact').innerText()), /^Counts so far 13 \/ 6 \/ 6/);

  await figure.getByRole('button', { name: /^Guarded/ }).click();
  assert.match(clean(await caption.innerText()), /^Nothing has run\. This supervisor keeps a count/);
  await next(figure, 7);
  assert.equal(clean(await caption.innerText()), 'Node run 7: supervisor: no progress (compliance again with the same input), escalate.');
  assert.match(clean(await figure.locator('.gz__table').nth(1).innerText()), /compliance \| needs compliance sign-off 2: second time: escalate billing \| needs billing figures first 1/);
  await next(figure, 1);
  assert.match(clean(await caption.innerText()), /^Node run 8: escalated to a human with the full trace\. The run ended in 8 node runs/);
  await figure.getByRole('button', { name: /^Naive/ }).click();
  assert.match(clean(await caption.innerText()), /^Nothing has run\. The recursion limit is 25/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the handoff cost: AABBAABBAABB is 17 calls reading 21,000 against 36 calls reading 1,200; ABCABCABCABC is 23; letters outside A to C are dropped; the token sliders change the reads', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-ma-handoff');
  const caption = figure.locator('[role="status"]');
  assert.equal(clean(await caption.innerText()), '12 turns, 5 switches. Swarm: 17 calls, and the answering calls read 21,000 tokens in all. Supervisor with specialists as tools: 36 calls, and the specialists read 1,200. The swarm makes fewer calls and reads 17.5 times the tokens.');
  const tables = figure.locator('.gz__table');
  assert.match(clean(await tables.nth(0).innerText()), /3 B A hands to B, B answers 4 1,200 9 300/);
  assert.equal(clean(await tables.nth(1).innerText()), 'Conversation Switches Swarm calls Swarm reads Sup. calls Sup. reads AAAAAAAAAAAA 0 12 21,000 36 1,200 AAAAAABBBBBB 1 13 21,000 36 1,200 AAAABBBBCCCC 2 14 21,000 36 1,200 AABBAABBAABB 5 17 21,000 36 1,200 ABCABCABCABC 11 23 21,000 36 1,200 ABABABABABAB 11 23 21,000 36 1,200');

  await figure.getByRole('button', { name: 'ABCABCABCABC' }).click();
  assert.match(clean(await caption.innerText()), /^12 turns, 11 switches\. Swarm: 23 calls/);
  await figure.getByLabel(/^Conversation/).fill('ab9cx');
  assert.equal(await figure.getByLabel(/^Conversation/).inputValue(), 'ABC');
  assert.match(clean(await caption.innerText()), /^3 turns, 2 switches\. Swarm: 5 calls, and the answering calls read 1,200 tokens in all\. Supervisor with specialists as tools: 9 calls, and the specialists read 300\./);
  await figure.getByLabel(/^Conversation/).fill('');
  assert.match(clean(await caption.innerText()), /^Type up to 24 letters/);
  await figure.getByRole('button', { name: 'AABBAABBAABB' }).click();
  await figure.getByLabel('Tokens in each answer').fill('300');
  assert.match(clean(await tables.nth(1).innerText()), /AABBAABBAABB 5 17 27,600 36 1,200/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gz__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the supervisor loop can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-ma-pingpong');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^Node run 2: billing ran\./);
  await context.close();
});
