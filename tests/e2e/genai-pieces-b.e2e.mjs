// The four pieces of the tokens track (the token explorer, the BPE trainer, the vocabulary budget, the special-token switch). Each is used the way a reader would and must
// show the numbers its trace computes (webapp/src/lib/play/traces/genai{Tokens,Bpe,Vocab,Special}.test.js check those against the lessons' own programs run in Python and
// tiktoken). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-token-explorer', 'genai-bpe-trainer', 'genai-vocab-budget', 'genai-special-parse'];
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

/** The value shown under a label in a row of meters. */
const meter = (figure, label) => figure.locator('.gb__meter').filter({ has: figure.page().locator('dt', { hasText: new RegExp(`^${label}$`, 'i') }) }).locator('dd').innerText();
const texts = (locator) => locator.allInnerTexts();
const clean = (s) => s.replace(/\s+/g, ' ').trim();

test('token explorer: the lab sentence is 119 characters and 23 words, 37 tokens on the toy against the 25 of cl100k_base; Hindi is 13 characters and 37 bytes; "apple " ends with the lone space', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-token-explorer');
  assert.equal(await meter(figure, 'Tokens'), '37');
  assert.equal(await meter(figure, 'Characters'), '119');
  assert.equal(await meter(figure, 'Words'), '23');
  assert.equal(await meter(figure, 'Characters per token'), '3.22');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /cl100k_base needs 25 tokens for this text/);
  assert.equal(await figure.locator('.gb__tok').count(), 37);
  assert.deepEqual((await texts(figure.locator('.gb__piece'))).slice(0, 3), ['The', '·cache', '·on']);
  assert.equal(await figure.locator('.gb__bar.is-toy b').innerText(), '37');

  await figure.getByRole('button', { name: 'Hindi', exact: true }).click();
  assert.equal(await meter(figure, 'Tokens'), '37');
  assert.equal(await meter(figure, 'Characters'), '13');
  assert.equal(await meter(figure, 'Bytes'), '37');
  assert.equal(await figure.locator('.gb__tok.is-byte').count(), 36, 'every byte but the space is half a character');
  assert.equal((await texts(figure.locator('.gb__piece'))).at(0), '0xE0');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /cl100k_base needs 13 tokens/);

  await figure.getByRole('button', { name: 'apple + trailing space' }).click();
  assert.deepEqual(await texts(figure.locator('.gb__piece')), ['a', 'pple', '·']);
  assert.deepEqual(await texts(figure.locator('.gb__id')), ['97', '298', '32']);

  await figure.getByLabel('Text to cut').fill('');
  assert.equal(await figure.locator('.gb__tok').count(), 0);
  assert.match(await figure.locator('.gb__notes').innerText(), /Type something above/);
  await figure.getByLabel('Text to cut').fill('Hello 🙂');
  assert.equal(await meter(figure, 'Bytes'), '10');
  assert.equal(await figure.locator('.gb__tok.is-byte').count(), 4, 'the emoji is four bytes with no merge');
  assert.match(await figure.locator('.gb__notes').innerText(), /gives exactly the text you typed/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('BPE trainer: the walkthrough merges es, est, est_, lo, low, ne with 3, 2, 1, 2, 1, 3 pairs tied; "smallest" gives e + w at rank 6; the paragraph is 436 tokens after 5 merges and 102 after 155', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-bpe-trainer');
  const next = figure.getByRole('button', { name: /Next/ });
  const range = figure.locator('.lec-step__range');
  assert.match(await figure.locator('.gb__steptitle').innerText(), /Start/);
  await next.click();
  assert.match(await figure.locator('.gb__steptitle').innerText(), /Merge 1: e \+ s → es/);
  assert.match(clean(await figure.locator('.gb__prow.is-chosen').innerText()), /^e \+ s merged 9$/);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /seen 9 times\. 3 pairs tie at 9; the rule "the pair met first"/);
  assert.match(await figure.locator('.gb__corpus + p').innerText(), /^86 tokens, 95 before this merge/, 'merging es removes one symbol for each of its 9 occurrences');
  for (let i = 0; i < 5; i += 1) await next.click();
  assert.match(await figure.locator('.gb__steptitle').innerText(), /Merge 6: n \+ e → ne/);
  await figure.getByRole('button', { name: 'the smallest pair' }).click();
  assert.match(await figure.locator('.gb__steptitle').innerText(), /Merge 6: e \+ w → ew/);
  await figure.getByRole('button', { name: 'the largest pair' }).click();
  assert.match(await figure.locator('.gb__steptitle').innerText(), /Merge 6: w \+ est_ → west_/);
  await range.fill('1');
  assert.match(await figure.locator('.gb__steptitle').innerText(), /Merge 1: t \+ _ → t_/, 'the largest pair rule starts with t + _');
  await figure.getByRole('button', { name: 'the pair met first' }).click();

  await range.fill('5');
  assert.deepEqual(await texts(figure.locator('.gb__rline.is-final .gb__sym')), ['low', 'est_'], 'lowest after five merges');
  await figure.getByRole('button', { name: /Section 5/ }).click();
  await range.fill('9');
  assert.match(await figure.locator('.gb__steptitle').innerText(), /Merge 9: low \+ _ → low_/);
  assert.match(await figure.locator('.gb__vocab + p').innerText(), /11 single symbols \+ 9 merges = 20 entries/);
  await figure.getByLabel('Apply the same merges in reverse order').check();
  assert.deepEqual(await texts(figure.locator('.gb__rline.is-final .gb__sym')), ['lo', 'w', 'es', 't', '_']);
  await figure.getByLabel('Apply the same merges in reverse order').uncheck();

  await figure.getByRole('button', { name: /paragraph/ }).click();
  assert.match(await figure.locator('.gb__hint').first().innerText(), /takes the largest pair when pairs tie/);
  await range.fill('5');
  assert.match(await figure.locator('.gb__corpus + p').innerText(), /^436 tokens/);
  await range.fill('155');
  assert.match(await figure.locator('.gb__steptitle').innerText(), /Merge 155: a \+ gain_ → again_/);
  assert.match(await figure.locator('.gb__corpus + p').innerText(), /^102 tokens/);
  assert.match(await figure.locator('.gb__vocab + p').innerText(), /26 single symbols \+ 155 merges = 181 entries/);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /every word is one token/);

  await figure.getByRole('button', { name: /Greedy trap/ }).click();
  await range.fill('2');
  assert.deepEqual(await texts(figure.locator('.gb__rline.is-final .gb__sym')), ['a', 'bb', 'b']);
  assert.match(await figure.locator('.gb__replaysec > p').innerText(), /BPE gives 3 tokens; the fewest this vocabulary could do is 2\./);
  await context.close();
});

test('vocabulary budget: Llama 3.2 1B is 1,235,814,400 parameters and 21.3% vocabulary, Llama 3 8B is 8,030,261,248 and 13.1%, 256,000 untied on the 1B body is 2,021,722,112 and 51.9%; a 20% share allows 118,792 tied or 59,396 untied entries', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-vocab-budget');
  const total = () => figure.locator('.gb__prow.is-total').innerText();
  assert.match(await total(), /1,235,814,400/);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /21\.3% of all the weights\. In fp16 .* 2\.47 GB/);
  assert.match(await figure.locator('.gb__hint', { hasText: 'published size' }).innerText(), /Llama 3\.2 1B config: 1,235,814,400 parameters/);
  assert.equal(await figure.locator('.gb__params .gb__prow').first().locator('b').innerText(), '262,668,288');
  assert.match(await figure.locator('.gb__params .gb__prow').nth(1).innerText(), /tied: shares the input embedding\s+0/);

  assert.match(await figure.locator('.gb__limit').innerText(), /20%\s+118,792\s+59,396/);
  await figure.getByRole('button', { name: '10%' }).click();
  assert.match(await figure.locator('.gb__limit').innerText(), /10%\s+52,796\s+26,398/);
  await figure.getByRole('button', { name: '50%' }).click();
  assert.match(await figure.locator('.gb__limit').innerText(), /50%\s+475,169\s+237,584/);

  await figure.getByRole('button', { name: '256,000' }).click();
  await figure.getByLabel('Tie the input and output matrices').uncheck();
  assert.match(await total(), /2,021,722,112/);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /51\.9% of all the weights/);
  assert.match(await figure.locator('.gb__hint', { hasText: 'configuration of your own' }).innerText(), /no published number/);

  await figure.getByRole('button', { name: 'Llama 3 8B' }).click();
  assert.match(await total(), /8,030,261,248/);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /13\.1% of all the weights/);
  assert.equal(await figure.getByLabel('Tie the input and output matrices').isChecked(), false);
  await figure.getByRole('button', { name: '32,000' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /3\.6% of all the weights/);
  await figure.getByRole('button', { name: '128,256' }).click();
  assert.match(await figure.locator('.gb__hint', { hasText: 'output matrix is' }).innerText(), /hidden size 4,096 the output matrix is 1\.05 GB in fp16.*1\.05 ms/);

  const toy = await figure.locator('.gb__toytable .gb__prow:not(.gb__phead)').allInnerTexts();
  assert.deepEqual(toy.map((r) => r.split(/\s+/)[0]), ['26', '31', '36', '46', '66', '106', '146', '181']);
  assert.deepEqual(toy.map((r) => r.split(/\s+/)[1]), ['534', '436', '392', '328', '253', '177', '137', '102']);
  assert.equal(toy[1].split(/\s+/).at(-1), '19.60');
  await context.close();
});

test('special tokens: the naive prompt has 25 ids and 6 control ids, the safe one 43 and 4, parsing off 81 and 0; abcd is 1 token and with the string in the middle 3 (15 with parsing off); the Instruct stop list ends after 7 tokens and the base list runs to 16', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-special-parse');
  assert.equal(await meter(figure, 'ids'), '25');
  assert.equal(await meter(figure, 'control ids'), '6');
  assert.equal(await figure.locator('.gb__chip.is-control').count() >= 6, true);
  assert.match(await figure.locator('.gb__hint', { hasText: 'Control ids in order' }).innerText(), /256, 257, 258, 257, 258, 259/);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /6 control ids where the template put 4: the message added 2/);

  await figure.getByRole('button', { name: /Safe: parsing off for the user text/ }).click();
  assert.equal(await meter(figure, 'ids'), '43');
  assert.equal(await meter(figure, 'control ids'), '4');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /Exactly the 4 control ids/);
  assert.match(await figure.locator('.gb__chip', { hasText: 'byte ids' }).first().innerText(), /39 byte ids/);
  await figure.getByRole('button', { name: 'One string, parsing off' }).click();
  assert.equal(await meter(figure, 'ids'), '81');
  assert.equal(await meter(figure, 'control ids'), '0');
  await figure.getByRole('button', { name: 'One string, parsing on' }).click();
  await figure.getByRole('button', { name: 'missing >' }).click();
  assert.equal(await meter(figure, 'control ids'), '4', 'a near miss is ordinary text');
  await figure.getByRole('button', { name: 'the exact string' }).click();
  assert.equal(await meter(figure, 'control ids'), '5', 'the template\'s 4 and one end-of-turn string from the message');

  const counts = () => texts(figure.locator('.gb__cuthead .gb__mono'));
  assert.deepEqual(await counts(), ['1 token', '3 tokens', '15 tokens']);
  await figure.getByRole('button', { name: 'string without >' }).click();
  assert.deepEqual((await counts())[1], '12 tokens', 'no control token: each of the 12 bytes is its own token');
  await figure.getByRole('button', { name: 'space before it' }).click();
  assert.deepEqual((await counts()).slice(0, 2), ['1 token', '2 tokens'], 'the space is its own token (32) before the control id, as in tiktoken');

  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /^7 tokens, ended by a stop id: yes\./);
  assert.equal(await figure.locator('.gb__stoptable .gb__prow.is-chosen').count(), 1);
  await figure.getByRole('button', { name: /Base list/ }).click();
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /^16 tokens, ended by a stop id: no, the script ran out\. 9 of them/);
  assert.equal(await figure.locator('.gb__stoptable .gb__prow:not(.gb__phead)').count(), 16);
  await figure.getByLabel(/128009/).check();
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /^7 tokens/);
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(390);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 390, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gb__corpus, .gb__vocab')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('the pieces work with reduced motion, every control has a name a keyboard user can find, and the token strings are not turned into ligatures', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-special-parse');
  assert.equal(await figure.locator('.gb__piece').first().evaluate((el) => getComputedStyle(el).fontVariantLigatures), 'none');
  await figure.getByRole('button', { name: /Safe: parsing off for the user text/ }).focus();
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.activeElement?.tagName), 'focus moved on');
  await context.close();
});
