// Four more GenAI foundations pieces (the citation gate of lesson 10, the stack load of lesson 11, the silent context cut of lesson 13, the four levels of valid of lesson 14).
// Each is used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genai*.test.js checks those against the lesson's printed
// output). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-citation-gate', 'genai-stack-load', 'genai-context-cut', 'genai-valid-levels'];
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

test('citation gate: the lesson draft is FOUND, FOUND, MISSING and goes to a person; a right case with a wrong claim passes and the verdict is clean', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-citation-gate');
  assert.deepEqual(await figure.locator('.gn__claim:not(.is-off) .gn__gate').allInnerTexts(), ['FOUND', 'FOUND', 'MISSING']);
  assert.match(await figure.locator('.gn__report').innerText(), /3 citation-shaped strings found[\s\S]*MISSING Varghese v\. China Southern Airlines Co\., Ltd\., 925 F\.3d 1339 \(11th Cir\. 2019\)[\s\S]*verdict: send to a person/);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /2 FOUND, 1 MISSING, 0 not looked at\. Its verdict: "send to a person"/);
  await figure.getByRole('button', { name: 'Right case, wrong claim' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /5 FOUND, 0 MISSING.*"every citation exists in the index"\. Of the 5 claims it does not block, 1 cites a case that does not say that/);
  assert.equal(await figure.locator('.gn__claim[data-outcome="slipped"]').count(), 1);
  await figure.getByRole('button', { name: 'Nothing the gate can read' }).click();
  assert.deepEqual(await figure.locator('.gn__claim .gn__gate').allInnerTexts(), ['FOUND', 'FOUND', 'FOUND', 'NOT LOOKED AT', 'NOT LOOKED AT']);
  await figure.getByLabel('Text for the citation gate').fill('The period is tolled by a stay.');
  assert.match(await figure.locator('.gn__report').innerText(), /^0 citation-shaped strings found[\s\S]*verdict: every citation exists in the index/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('stack load: 8 passages cost $0.00345 for the same 5.703 s; p 0.10 with 2 retries is 1.110 calls; 3 providers with 2 retries wait up to 37.5 s; 85 rounds are 255 calls, 28.3 times 3 rounds', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-stack-load');
  assert.match(await figure.locator('.lec-step__caption:visible').innerText(), /prompt is 1,450 tokens, the request costs \$0\.00245 and takes 5\.703 s, and the model call is 96\.4% of the time/);
  await figure.getByRole('button', { name: '8 passages' }).click();
  assert.match(await figure.locator('.lec-step__caption:visible').innerText(), /2,450 tokens.*\$0\.00345.*5\.703 s.*\+41%/);
  await figure.getByRole('button', { name: 'Retries, fallback and cache' }).click();
  await figure.getByRole('button', { name: 'p 0.10, 2 retries' }).click();
  assert.match(await figure.locator('.gn__card').first().innerText(), /1\.110/);
  await figure.getByRole('button', { name: 'Provider down (p 1)' }).click();
  assert.match(await figure.locator('.gn__card').first().innerText(), /4\.000/);
  await figure.getByRole('button', { name: 'Worst case: 3 providers, 2 retries' }).click();
  assert.match(await figure.locator('.gn__card').nth(2).innerText(), /37\.5 s/);
  assert.deepEqual(await figure.locator('.gn__drow b').allInnerTexts(), ['3.5 s', '7.5 s', '15.0 s', '25.0 s', '37.5 s']);
  await figure.getByRole('button', { name: 'Cache hit rate 30%' }).click();
  assert.match(await figure.locator('.gn__card').nth(4).innerText(), /\$2\.24/);
  await figure.getByRole('button', { name: 'A loop with no cap' }).click();
  await figure.getByRole('button', { name: /85 rounds/ }).click();
  assert.match(await figure.locator('.gn__lrow.gn__cols-loop.is-best').innerText(), /255\s+\$0\.8160\s+510\.0 s\s+\$816\.00/);
  assert.match(await figure.locator('.lec-step__caption:visible').innerText(), /28\.3 times the 3-round loop/);
  await context.close();
});

test('context cut: 813 repeats pass whole (4,094), 814 come back as 2,050 with HTTP 200 and no error, and 8,192 holds the 1,000-repeat prompt whole (5,029)', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-context-cut');
  assert.match(await figure.locator('.gn__response').innerText(), /usage\.prompt_tokens: 2,050/);
  await figure.getByRole('button', { name: '813', exact: true }).click();
  assert.match(await figure.locator('.gn__response').innerText(), /HTTP 200 OK\s+error: none\s+usage\.prompt_tokens: 4,094/);
  await figure.getByRole('button', { name: '814', exact: true }).click();
  const response = await figure.locator('.gn__response').innerText();
  assert.match(response, /HTTP 200 OK\s+error: none\s+usage\.prompt_tokens: 2,050/);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /3 tokens over the window.*kept 2,050 of your 4,099/);
  assert.match(await figure.locator('.gn__hint.gn__mono').last().innerText(), /truncating input prompt limit=2050 prompt=4099 keep=4 new=2050/);
  await figure.getByRole('button', { name: '1,000', exact: true }).click();
  await figure.getByRole('button', { name: /8,192/ }).click();
  assert.match(await figure.locator('.gn__response').innerText(), /usage\.prompt_tokens: 5,029/);
  await figure.getByLabel('Repeats (a number)').fill('3000');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /kept 4,098 of your 15,029/);
  assert.match(await figure.innerText(), /is a guess/);
  await context.close();
});

test('valid levels: A-1004 passes the three machine levels and is false; the scorecard says A 805.00, B 60.00; a price of 500 stops at level 3 and the record check keeps it out of the payments', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-valid-levels');
  await figure.getByRole('button', { name: 'A-1004', exact: true }).click();
  assert.deepEqual(await figure.locator('.gn__level em').allInnerTexts(), [' (passes)', ' (passes)', ' (passes)', ' (fails)']);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /passes every level a machine can check, and it is wrong: the condition/i);
  assert.match(await figure.locator('.gn__score').nth(1).innerText(), /Design A\s+4\s+0\s+4\s+805\.00[\s\S]*Design B\s+5\s+2\s+1\s+60\.00/);
  assert.match(await figure.locator('.lec-step__caption').nth(1).innerText(), /NOT approved: design A has 4 silent error\(s\), design B has 1 silent error\(s\)/);
  await figure.getByRole('button', { name: 'A-1008', exact: true }).click();
  await figure.getByRole('button', { name: 'Price 500' }).click();
  assert.deepEqual(await figure.locator('.gn__level em').allInnerTexts(), [' (passes)', ' (passes)', ' (fails)', ' (fails)']);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /Stopped at level 3/);
  assert.match(await figure.locator('.gn__score').nth(1).innerText(), /Design B\s+4\s+2\s+2\s+525\.00/);
  await figure.getByLabel(/Also gate on level 3/).check();
  assert.match(await figure.locator('.gn__score').nth(1).innerText(), /Design B\s+4\s+3\s+1\s+60\.00/);
  await figure.getByRole('button', { name: 'A-1001', exact: true }).click();
  await figure.getByRole('button', { name: 'Add a chatty prefix' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /Stopped at level 1/);
  await figure.getByLabel('The model reply, as text').fill('{"order_id": "A-1001", "item_price": 40.0, "days_since_delivery": 12, "condition": "unused"}');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /passes all three levels a machine can check, and it is true/i);
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(390);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 390, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gn__mwrap, .gn__matrix')).length);
    assert.equal(overflow, 0, `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('the pieces work with reduced motion and every control has a name a keyboard user can find', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  await context.close();
});
