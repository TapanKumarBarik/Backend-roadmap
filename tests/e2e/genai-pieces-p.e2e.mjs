// The four pieces of the AI Agents track lessons 01, 02, 04 and 05 (workflow against agent cost, the ReAct loop with its growing prompt, the tool-argument validator, the message ledger with a trim
// window). Each is used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genaiAgent{Cost,React,Schema,Ledger}.test.js check those against the lessons'
// own programs). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces must be registered
// (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-agent-cost', 'genai-agent-react', 'genai-agent-schema', 'genai-agent-ledger'];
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
const fact = async (figure, label) => clean(await figure.locator('.gp__fact').filter({ has: figure.page().locator('.gp__factlabel', { hasText: label }) }).first().innerText());

test('workflow against agent: 0.538 against 0.720 at 90% coverage, break-even 0.853; at 85% the agent is cheaper (0.732 against 0.720); a person at 20.00 moves the break-even to 0.872', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-cost');
  assert.match(clean(await figure.locator('.lec-step__caption').innerText()), /^At 90% coverage a request costs 0\.538 on the workflow and 0\.720 on the agent: the workflow is cheaper\. The two cost the same at a coverage of 0\.853\./);
  assert.match(await fact(figure, 'Break-even coverage'), /0\.853/);
  assert.match(clean(await figure.locator('.gp__table tbody tr').nth(2).innerText()), /^90% 0\.538 87\.3% 0\.720 85\.0% workflow$/);
  assert.match(clean(await figure.locator('.gp__table tbody tr').nth(7).innerText()), /^50% 2\.090 48\.5% 0\.720 85\.0% agent$/);
  assert.match(clean(await figure.locator('.gp__list li').nth(0).innerText()), /0\.50 to take over: break-even coverage 0\.691/);
  assert.match(clean(await figure.locator('.gp__list li').nth(3).innerText()), /20\.00 to take over: break-even coverage 0\.872/);

  await figure.getByLabel('Coverage: the share of requests that fit the workflow\'s graph').fill('85');
  assert.match(clean(await figure.locator('.lec-step__caption').innerText()), /^At 85% coverage a request costs 0\.732 on the workflow and 0\.720 on the agent: the agent is cheaper\./);
  await figure.getByLabel('What a person costs to take over').fill('40');
  assert.match(await fact(figure, 'Break-even coverage'), /0\.872/);
  await figure.getByRole('button', { name: 'Back to the lesson\'s numbers' }).click();
  assert.match(await fact(figure, 'Break-even coverage'), /0\.853/);
  assert.equal(await figure.locator('svg[role="img"]').count(), 1);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('ReAct loop: call 1 is sent 64 characters, call 2 341, call 3 608 (1,013 in all), the recorded run says 203 tokens and 55%; 8 steps of 1,000-token observations are 40,140 tokens, 76% saved by the cut', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-react');
  const caption = figure.locator('.lec-step__caption').first();
  const next = figure.getByRole('button', { name: /Next/ });
  assert.match(await caption.innerText(), /^Before the first call: the prompt is the question alone, 64 characters here\./);
  await next.click();
  assert.match(await caption.innerText(), /^Call 1 of 3 was sent 64 characters/);
  assert.match(await caption.innerText(), /search\[Tessara Optics\]/);
  await next.click();
  assert.match(await caption.innerText(), /^Call 2 of 3 was sent 341 characters \(call 1 was sent 64/);
  assert.equal(await figure.locator('.gp__line.is-new').count(), 3);
  await next.click();
  assert.match(clean(await caption.innerText()), /^Call 3 of 3 was sent 608 characters.*finish\[Karvel\].*answer Karvel\. Sent so far across the calls: 1,013 characters\./);
  assert.match(clean(await figure.locator('.gp__hint', { hasText: 'Recorded run' }).innerText()), /the final prompt was 203 tokens: question 15, thoughts 51, actions 26, observations 111 \(55%\)\./);

  assert.match(await fact(figure, 'Input tokens'), /3,400/);
  assert.match(await fact(figure, 'Of which observations'), /1,500 \(44%\)/);
  await figure.getByLabel('Tool steps, k').fill('8');
  await figure.getByRole('button', { name: '1,000', exact: true }).click();
  assert.match(await fact(figure, 'Input tokens'), /40,140/);
  assert.match(await fact(figure, 'Of which observations'), /36,000 \(90%\)/);
  await figure.getByLabel('Cut each observation to at most 150 tokens').check();
  assert.match(await fact(figure, 'Input tokens'), /9,540/);
  assert.match(await fact(figure, 'Saved by the cut'), /76%.*from 40,140 to 9,540/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('argument validator: the three problems of the last case, the enum miss and a boolean for an integer in Python\'s words, not-JSON text, and an OK', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-schema');
  const messages = () => figure.locator('.gp__msgs li').evaluateAll((l) => l.map((x) => x.textContent));
  assert.match(clean(await figure.locator('.gp__verdict').innerText()), /^REJECTED with 3 messages\./);
  assert.deepEqual(await messages(), ['arguments.title: text is shorter than 3 characters', "arguments.attendees: expected array, got str ('ana')", 'arguments.duration_minutes: 5 is less than the minimum of 15']);

  await figure.getByLabel('One of the lesson\'s eleven cases').selectOption({ label: 'enum miss' });
  assert.deepEqual(await messages(), ["arguments.priority: 'urgent' is not one of ['low', 'normal', 'high']"]);
  await figure.getByLabel('One of the lesson\'s eleven cases').selectOption({ label: 'boolean for integer' });
  assert.deepEqual(await messages(), ['arguments.duration_minutes: expected integer, got bool (True)']);

  const area = figure.getByLabel('The arguments of the call, as JSON text');
  await area.fill('{"title": "Design review", "attendees": [], "duration_minutes": 45.0}');
  assert.deepEqual(await messages(), ['arguments.duration_minutes: expected integer, got float (45.0)']);
  await area.fill('{"title": "Design review", "attendees": [], "duration_minutes": 45}');
  assert.match(clean(await figure.locator('.gp__verdict').innerText()), /^OK: no messages\./);
  assert.equal(await figure.getByLabel('One of the lesson\'s eleven cases').inputValue(), '1', 'the text is the lesson\'s second case, so the list says so');
  await area.fill('{"title": }');
  assert.match(clean(await figure.locator('.gp__verdict').innerText()), /^Not valid JSON: /);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('message ledger: the last 3 messages leave two orphan tool messages, a window of 4 is fine, 7 and 8 are not; whole turns keep 6 of 11; an unanswered call is marked', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-agent-ledger');
  const caption = figure.locator('.lec-step__caption');
  assert.match(clean(await caption.innerText()), /^Keeping the last 3 of 11 messages: the window starts with a tool message\. The check finds 2 problems\./);
  assert.equal(await figure.locator('.gp__msg.is-orphan').count(), 2);
  assert.equal(await figure.locator('.gp__msg.is-cut').count(), 8);
  assert.deepEqual(await figure.locator('.gp__msgs li').evaluateAll((l) => l.map((x) => x.textContent)), ["messages[0]: tool message 'call_2a' does not follow an assistant message with that tool call", "messages[1]: tool message 'call_2b' does not follow an assistant message with that tool call"]);
  assert.match(await figure.locator('.gp__hint', { hasText: 'stand-in server answers' }).innerText(), /HTTP 400: Invalid parameter 'messages': messages\[0\]: tool message 'call_2a'/);
  const counts = await figure.locator('.gp__chip').evaluateAll((c) => c.map((x) => x.getAttribute('aria-label')));
  assert.deepEqual(counts.slice(0, 8), ['n = 1: no problems', 'n = 2: 1 problem', 'n = 3: 2 problems', 'n = 4: no problems', 'n = 5: no problems', 'n = 6: no problems', 'n = 7: 1 problem', 'n = 8: 2 problems']);

  await figure.getByRole('button', { name: 'n = 4: no problems' }).click();
  assert.match(clean(await caption.innerText()), /^Keeping the last 4 of 11 messages: the window starts with an? assistant message\. The check finds no problems\./);
  await figure.getByRole('button', { name: 'Whole turns (trim_by_turns)' }).click();
  await figure.getByRole('button', { name: 'n = 6: no problems' }).click();
  assert.match(clean(await caption.innerText()), /^Keeping whole turns, up to 6 messages \(6 of 11 kept\)/);
  assert.equal(await figure.locator('.gp__msg.is-cut').count(), 5);

  await figure.getByRole('button', { name: /The last n messages/ }).click();
  await figure.getByLabel('The host answered only the first call of turn 2').check();
  await figure.getByRole('button', { name: /^n = 10:/ }).click();
  assert.deepEqual(await figure.locator('.gp__msgs li').evaluateAll((l) => l.map((x) => x.textContent)), ["messages[7]: tool call 'call_2b' has no tool message after it"]);
  assert.equal(await figure.locator('.gp__msg.is-unanswered').count(), 1);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gp__tablewrap, .gp__code')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the ReAct calls can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-agent-react');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^Call 2 of 3 was sent 341 characters/);
  await context.close();
});
