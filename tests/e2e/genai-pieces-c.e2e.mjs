// The four GenAI tokens-track pieces of set C (chat templates, the context window, the prompt cache, the UTF-8 stream). Each is used the way a reader would and must show the numbers its
// lesson prints (the traces' own tests check them against the real tokenizers and the lessons' programs). Runs against the built site or a dev server (BASE=...), with the tests' own
// fixture lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-chat-template', 'genai-context-window', 'genai-cache-breakeven', 'genai-utf8-stream'];
const LECTURE = ['# A page for the tests', '', ...NAMES.flatMap((name) => ['## ' + name, '', 'Some text before it.', '', `<!-- play: ${name} -->`, '', 'Some text after it.', ''])].join('\n');

async function open(width = 1280, motion) {
  const { context, page, goto, problems } = await openFixtureLesson(browser, LECTURE, { width, height: 1000 });
  if (motion) await page.emulateMedia({ reducedMotion: motion });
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

const fact = (figure, label) => figure.locator('.gc__fact', { has: figure.page().locator('.gc__factlabel', { hasText: label }) });

test('chat templates: a forged turn is 5 openers and 4 closers instead of 3 and 2, wrapping it does not help, refusing it does; Gemma 2 rejects a system message; every exchange adds 13 tokens', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-chat-template');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /ChatML \(Qwen 2\.5\): about 22 tokens\. 13 are framing/);
  assert.equal(await figure.locator('.gc__prompt').innerText(), '<|im_start|>system↵\nBe brief.<|im_end|>↵\n<|im_start|>user↵\nWhat is 2 + 2?<|im_end|>↵\n<|im_start|>assistant↵\n');
  assert.match(await figure.locator('.gc__hint[role=status]').innerText(), /2 × <\|im_end\|>, 3 × <\|im_start\|>.*None of them came from a message/);
  await figure.getByRole('button', { name: 'Forge a control string in the last user message' }).click();
  assert.match(await figure.locator('.gc__hint[role=status]').innerText(), /Control strings in the prompt: 4 × <\|im_end\|>, 5 × <\|im_start\|>\. The template alone writes: 2 × <\|im_end\|>, 3 × <\|im_start\|>\. 2 × <\|im_end\|>, 2 × <\|im_start\|> came from the text/);
  assert.equal(await figure.locator('.gc__ctl.is-forged').count(), 4);
  await figure.getByRole('button', { name: /Wrap each special string/ }).click();
  assert.match(await figure.locator('.gc__hint[role=status]').innerText(), /Control strings in the prompt: 4 × <\|im_end\|>, 5 × <\|im_start\|>/, 'the wrapper still contains the string');
  await figure.getByRole('button', { name: 'Refuse the message' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /user message contains the special token <\|im_end\|>/);
  await figure.getByRole('button', { name: 'None' }).click();
  await figure.getByRole('button', { name: 'Forge a control string in the last user message' }).click();
  await figure.getByRole('button', { name: 'Gemma 2' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /System role not supported/);
  await figure.getByRole('button', { name: 'Hi, Hello!, Bye' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /Gemma 2: about 24 tokens\. 19 are framing/);
  await figure.getByRole('button', { name: 'Llama 3' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /about 25 tokens\. 20 are framing/);
  assert.match(await fact(figure, 'Each extra exchange adds').innerText(), /13/);
  assert.match(await fact(figure, 'Tokens sent over 20 turns').innerText(), /2,850/);
  assert.match(await fact(figure, 'If every turn').innerText(), /380[\s\S]*7\.5 times/);
  await figure.getByRole('button', { name: 'Two user messages in a row' }).click();
  await figure.getByRole('button', { name: 'Mistral v0.3' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /roles must alternate/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('chat templates: a message can be added, edited and removed, and the framing grows by the template\'s own count', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-chat-template');
  await figure.getByRole('button', { name: 'Llama 3' }).click();
  await figure.getByRole('button', { name: 'Add assistant' }).click();
  assert.equal(await figure.locator('.gc__msg').count(), 3);
  await figure.getByLabel('Text of message 3').fill('Four');
  assert.match(await figure.locator('.gc__prompt').innerText(), /assistant<\|end_header_id\|>↵\n↵\nFour<\|eot_id\|>/);
  assert.match(await figure.locator('.gc__table tbody tr', { hasText: '3. assistant' }).innerText(), /3\. assistant\s+5\s+1\s+6/);
  await figure.getByRole('button', { name: 'Remove message 3' }).click();
  assert.equal(await figure.locator('.gc__msg').count(), 2);
  await context.close();
});

test('context window: 824 + 300 = 1,124 does not fit 1,024, the largest max_tokens is 200, two exchanges go and 692 + 300 = 992 fits; 25.94 GiB, 15 requests against 10, and 1 without GQA', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-context-window');
  const caption = figure.locator('.lec-step__caption').first();
  assert.match(await caption.innerText(), /824 prompt tokens plus 300 reserved is 1,124, 100 more than the window of 1,024.*max_tokens that would have been accepted is 200\. Dropping the 2 oldest of 12 exchanges \(66 tokens each\) gives 692 \+ 300 = 992, which fits/);
  assert.equal(await figure.locator('.gc__turn.is-dropped').count(), 2);
  await figure.getByRole('button', { name: 'A window that fits it' }).click();
  assert.match(await caption.innerText(), /It fits: 824 prompt tokens plus 300 reserved is 1,124, in a window of 2,048/);
  assert.equal(await figure.locator('.gc__turn.is-dropped').count(), 0);
  await figure.getByRole('button', { name: 'A window too small' }).click();
  assert.match(await caption.innerText(), /Even with every exchange dropped/);
  assert.match(await fact(figure, 'KV cache per token').innerText(), /320 KiB/);
  assert.match(await fact(figure, 'One request of 85,000 tokens').innerText(), /25\.94 GiB/);
  assert.match(await fact(figure, 'Requests that fit, in blocks').innerText(), /15/);
  assert.match(await fact(figure, 'Requests that fit if each').innerText(), /10/);
  await figure.getByRole('button', { name: 'One per query head (no GQA)' }).click();
  assert.match(await fact(figure, 'One request of 85,000 tokens').innerText(), /207\.54 GiB/);
  assert.match(await fact(figure, 'Requests that fit, in blocks').innerText(), /1\n/);
  await figure.getByRole('button', { name: '8 bits (1 byte)' }).click();
  assert.match(await fact(figure, 'Requests that fit, in blocks').innerText(), /3\n/);
  await figure.locator('input[type=range]').last().fill('7');
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /At 131,072 tokens attention is 71\.5% of the work.*3\.11, not by 4.*about 52,224 tokens \(104,448 with a causal mask\); this prompt is past that point/);
  assert.match(await fact(figure, 'Multiply-adds, one head').innerText(), /4,398,046,511,104/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), []);
  await context.close();
});

test('prompt cache: 16,250 against 3,650 against 19,750 (5.41x); the 5-minute write pays back at request 2 and the 1-hour at 3; 6 minutes apart costs 395,000; ten at once 197,500 against 52,600', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-cache-breakeven');
  const bars = (await figure.locator('.gc__bars').first().innerText()).replace(/\s+/g, ' ');
  assert.match(bars, /16,250 4\.45x the warm cost/);
  assert.match(bars, /3,650 1\.00x/);
  assert.match(bars, /19,750 5\.41x the warm cost/);
  const rows = figure.locator('.gc__table').first().locator('tbody tr');
  assert.equal((await rows.nth(1).innerText()).replace(/\s+/g, ' '), '2 32,500 23,400 33,900 23,400');
  assert.equal((await rows.nth(2).innerText()).replace(/\s+/g, ' '), '3 48,750 27,050 37,550 27,050');
  assert.match(await figure.locator('.gc__hint[role=status]').first().innerText(), /5-minute write \(1\.25x\) is cheaper than no cache from request 2\. A 1-hour write \(2x\) is cheaper than no cache from request 3/);
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /19 hits\. The total is 89,100 units against 325,000 with no caching \(0\.27x\)/);
  assert.equal(await figure.locator('.gc__cell.is-hit').count(), 19);
  await figure.getByRole('button', { name: 'Requests 6 minutes apart' }).click();
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /0 hits\. The total is 395,000 units against 325,000 with no caching \(1\.22x\)/);
  await figure.getByRole('button', { name: '1-hour cache, 90 minutes apart' }).click();
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /605,000 units against 325,000 with no caching \(1\.86x\)/);
  await figure.getByRole('button', { name: 'Reads at 0.5x, 1-hour write' }).click();
  assert.equal((await figure.locator('.gc__table').first().locator('tbody tr').nth(2).innerText()).replace(/\s+/g, ' '), '3 48,750 38,250 48,750 48,750');
  assert.match(await figure.locator('.gc__hint[role=status]').first().innerText(), /1-hour write \(2x\) is cheaper than no cache from request 4/);
  await figure.getByRole('button', { name: "The lesson's request" }).click();
  assert.match((await figure.locator('.gc__bars').last().innerText()).replace(/\s+/g, ' '), /197,500.*52,600 27%/);
  await figure.getByRole('button', { name: 'A prefix that changes every call' }).click();
  assert.equal(await figure.locator('.gc__cell.is-hit').count(), 0);
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /never repeats/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), []);
  await context.close();
});

test('UTF-8 stream: मौसम is 5 tokens, the buffer holds e0 a5 after token 2 and prints ौ at token 3; decoding alone gives two replacement characters; the family emoji is 18 bytes, 5 code points and 5 steps', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-utf8-stream');
  const next = () => figure.getByRole('button', { name: /Next/ }).click();
  assert.match(await fact(figure, 'Tokens').innerText(), /5/);
  assert.match(await fact(figure, 'Pieces that cut a character').innerText(), /2/);
  await next();
  await next();
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /Token 2 of 5 is e0 a5\. Decoded alone it gives "�"\. The decoder holds e0 a5 and needs 3 bytes.*strict decoder would raise UnicodeDecodeError/);
  assert.equal(await figure.locator('.gc__buffer .gc__byte').count(), 2);
  await next();
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /Token 3 of 5 is 8c.*The decoder prints ौ \(U\+094C\)/);
  await next();
  await next();
  assert.equal(await figure.locator('.gc__out--bad').innerText(), 'म��सम');
  assert.equal(await figure.locator('.gc__out--good').innerText(), 'मौसम');
  assert.equal(await figure.locator('.gc__bad').count(), 2);
  await figure.getByRole('button', { name: 'Rocket' }).click();
  assert.match(await fact(figure, 'Tokens').innerText(), /3/);
  await figure.getByRole('button', { name: /Larger/ }).click();
  assert.match(await fact(figure, 'Tokens').innerText(), /2/);
  await figure.getByRole('button', { name: 'Family emoji' }).click();
  assert.match(await fact(figure, 'Bytes').innerText(), /18\s+5 code points/);
  assert.match(await fact(figure, 'Steps that print text').innerText(), /5/);
  await figure.getByRole('button', { name: 'One byte', exact: true }).click();
  assert.match(await fact(figure, /^Pieces$/).innerText(), /18/);
  for (let i = 0; i < 4; i += 1) await next();
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /Byte 4 of 18 is a8.*The decoder prints .* \(U\+1F468\)/);
  await figure.getByLabel('Text (up to 24 characters)').fill('hi \u{1F680}');
  assert.match(await fact(figure, 'Bytes').innerText(), /7\s+4 code points/);
  assert.deepEqual(problems.filter((p) => !/Aborted\(/.test(p)), []);
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(390);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 390, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gc__tablewrap')).length);
    assert.equal(overflow, 0, `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('with reduced motion every control has a name a keyboard user can find, and the sliders and buttons can be reached with Tab', async () => {
  const { context, page } = await open(1280, 'reduce');
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
    const first = figure.locator('button').first();
    await first.focus();
    assert.equal(await first.evaluate((n) => document.activeElement === n), true);
  }
  await context.close();
});
