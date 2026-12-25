// The three pieces of the training track lessons 12, 13 and 15 (the LoRA size and memory calculator, the NF4 quantizer, the Q8_0 / Q4_0 block step-through). Each is used the way
// a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genai{LoraSize,Nf4,QuantBlock}.test.js check those against the lessons' own programs run
// in Python). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-lora-size', 'genai-nf4-quantizer', 'genai-quant-block'];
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
const texts = (locator) => locator.allInnerTexts();
/** The value of one of the numbers in the grid of facts. */
const fact = (figure, label) => figure.locator('.gl__fact').filter({ hasText: label }).locator('b').innerText();
const row = (figure, first) => figure.locator('.gl__table tbody tr').filter({ has: figure.page().locator('th', { hasText: new RegExp(`^${first}$`) }) });

test('LoRA calculator: Llama-3-8B, all seven matrices, r=16 is 41,943,040 numbers (0.52% of 8,030,261,248, 83.9 MB), 128.5 GB to fine-tune against 16.7 GB with LoRA; Qwen2.5-0.5B is 8,798,208 and 7.9 against 1.1 GB', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-lora-size');
  assert.equal(await fact(figure, 'Adapter numbers'), '41,943,040');
  assert.equal(await fact(figure, 'Of the whole model'), '0.52%');
  assert.equal(await fact(figure, 'File at 16 bits'), '83.9 MB');
  assert.equal(await fact(figure, 'Each +1 of rank adds'), '2,621,440');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /all 7 linear at r = 16: 41,943,040 numbers/);
  assert.deepEqual((await texts(row(figure, 'q_proj').locator('td'))).map(clean), ['4,096 x 4,096', '131,072', '4,194,304']);
  assert.deepEqual((await texts(row(figure, 'k_proj').locator('td'))).map(clean).slice(0, 2), ['4,096 x 1,024', '81,920']);
  assert.match(clean(await figure.locator('.gl__table tr.is-now').innerText()), /Total 1,310,720 41,943,040/);
  const mem = clean(await figure.locator('.gl__mem').innerText());
  assert.match(mem, /Full fine-tuning 128\.5 GB/);
  assert.match(mem, /LoRA 16\.7 GB/);
  assert.match(mem, /base 16\.1 GB \+ adapter state 0\.67 GB/);
  assert.match(mem, /7\.7 times less than full fine-tuning\. The frozen base is 96% of the LoRA memory/);
  assert.match(mem, /full fine-tuning needs 128\.5 GB \(does not fit\) and LoRA needs 16\.7 GB \(fits\)/);

  await figure.getByRole('button', { name: 'Qwen2.5-0.5B' }).click();
  assert.equal(await fact(figure, 'Adapter numbers'), '8,798,208');
  assert.match(clean(await figure.locator('.gl__mem').innerText()), /Full fine-tuning 7\.9 GB.*LoRA 1\.1 GB.*base 1\.0 GB \+ adapter state 0\.14 GB.*7\.0 times less/);

  await figure.getByRole('button', { name: 'Llama-3-8B' }).click();
  await figure.getByRole('button', { name: 'q, v', exact: true }).click();
  assert.equal(await fact(figure, 'Adapter numbers'), '6,815,744');
  assert.equal(await fact(figure, 'Of the whole model'), '0.085%');
  await figure.locator('input[type=range]').fill('8');
  assert.equal(await fact(figure, 'Adapter numbers'), '3,407,872');
  assert.equal(await fact(figure, 'Of the 7 block matrices'), '0.049%');
  await figure.getByRole('button', { name: /attention/ }).click();
  await figure.locator('input[type=range]').fill('64');
  assert.equal(await fact(figure, 'Adapter numbers'), '54,525,952');
  assert.equal(await fact(figure, 'Of the 7 block matrices'), '0.78%');

  for (const m of ['q_proj', 'k_proj', 'v_proj', 'o_proj']) await figure.getByLabel(`Adapt ${m}`).uncheck();
  assert.match(await figure.locator('.lec-step__caption').innerText(), /No matrix is selected/);
  assert.equal(await fact(figure, 'Adapter numbers'), '0');
  assert.deepEqual(problems.filter((p) => !/404/.test(p)), [], 'nothing the browser objected to');
  await context.close();
});

test('NF4 quantizer: 0.100 rounds to 0.0796 on NF4 and 0.0667 on even levels; RMS error 0.00181 / 0.00200 at block 64 and 0.00224 / 0.00303 at 16384; with one outlier 0.00191 at block 64 and 0.00986 at 16384, 5.2 times worse', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-nf4-quantizer');
  assert.equal(await figure.locator('.gl__tick').count(), 32);
  assert.equal(await figure.locator('.gl__tick.is-hit').count(), 2, 'one level lit on each ruler');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /NF4: 0\.100 rounds to 0\.0796, off by 0\.0204\. Even: 0\.100 rounds to 0\.0667, off by 0\.0333\./);
  await figure.locator('input[type=range]').fill('-0.5');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /NF4: −0\.500 rounds to −0\.5251, off by 0\.0251\. Even: −0\.500 rounds to −0\.4667, off by 0\.0333\./);
  await figure.locator('input[type=range]').fill('1');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /NF4: 1\.000 rounds to 1\.0000, off by 0\.0000/);

  const errors = async (first) => (await texts(row(figure, first).locator('td'))).map(clean);
  assert.deepEqual(await errors('64'), ['4.500', '0.00181', '0.00200']);
  assert.deepEqual(await errors('256'), ['4.125', '0.00196', '0.00234']);
  assert.deepEqual(await errors('4096'), ['4.0078', '0.00212', '0.00277']);
  assert.deepEqual(await errors('16384'), ['4.0020', '0.00224', '0.00303']);
  assert.match(await figure.locator('.gl__hint[role=status]').innerText(), /NF4 is the lower at every block size \(0\.00181 against 0\.00200 at block 64\)/);
  assert.match(await figure.locator('.gl__hint').last().innerText(), /Block 64: scale 0\.0522\. .* 5 of its 64 weights come back as exactly zero/);

  await figure.getByLabel(/Put one outlier/).check();
  assert.deepEqual(await errors('64'), ['4.500', '0.00191', '0.00221']);
  assert.deepEqual(await errors('16384'), ['4.0020', '0.00986', '0.01602']);
  assert.match(await figure.locator('.gl__hint[role=status]').innerText(), /block 64 keeps the other weights at 0\.00191, but one scale for all 16,384 weights gives 0\.00986, 5\.2 times worse/);
  assert.match(await figure.locator('.gl__hint').last().innerText(), /Block 64: scale 0\.4000\. .* 32 of its 64 weights come back as exactly zero/);
  await figure.getByRole('button', { name: '16384', exact: true }).click();
  assert.match(await figure.locator('.gl__hint').last().innerText(), /Block 16384: scale 0\.4000\. .* 9939 of its 16384 weights/);
  await context.close();
});

test('Q8_0 / Q4_0 step-through: the first Q4_0 block has bytes 28 9e 05 dd 5a f7, scale -0.006011962890625, weight 0 +0.01883 to +0.01804, the largest weight on code 0; all blocks 9,216 bytes, error 0.00172; Q8_0 is 17,408 bytes and 0.00011', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-quant-block');
  const range = figure.locator('.lec-step__range');
  const caption = () => figure.locator('.lec-step__caption').innerText();
  assert.equal(await figure.locator('.gl__cell').count(), 32);
  assert.equal((await texts(figure.locator('.gl__cell b'))).at(0), '+0.01883');
  await range.fill('1');
  assert.match(await caption(), /\+0\.04808 \(weight 16\)\. The scale is that divided by -8: −0\.006010298330746424/);
  assert.equal(await figure.locator('.gl__cell.is-top').count(), 1);
  await range.fill('2');
  assert.match(await caption(), /−0\.006010298330746424 becomes −0\.006011962890625/);
  assert.equal(await fact(figure, 'Scale bits'), '0x9e28');
  await range.fill('3');
  assert.match(await caption(), /\(weight 16\) becomes 0, the lowest code/);
  assert.equal(clean(await figure.locator('.gl__cell').nth(16).innerText()), '16 0 (−8)');
  await range.fill('4');
  assert.deepEqual((await texts(figure.locator('.gl__byte'))).slice(0, 6), ['28', '9e', '05', 'dd', '5a', 'f7']);
  assert.equal(await figure.locator('.gl__byte').count(), 18);
  assert.match(await caption(), /18 bytes: 2 for the scale, then 16, two nibbles each.*4\.50 bits a weight/);
  await range.fill('5');
  assert.match(await caption(), /Weight 0 was \+0\.01883 and comes back as \+0\.01804\. The largest error in this block is 0\.00295, at weight 29\./);
  assert.equal(await figure.locator('.gl__cell.is-worst').count(), 1);
  await range.fill('6');
  assert.equal(await fact(figure, 'Bytes'), '9,216 (18 a block)');
  assert.equal(await fact(figure, 'Bits a weight'), '4.50');
  assert.equal(await fact(figure, 'RMS error'), '0.00172');
  assert.equal(await fact(figure, 'Relative error'), '0.0858');
  assert.match(await caption(), /9,216 bytes against 32,768 in 16 bits/);

  await figure.getByRole('button', { name: /Q8_0/ }).click();
  assert.equal(await fact(figure, 'Bytes'), '17,408 (34 a block)');
  assert.equal(await fact(figure, 'Bits a weight'), '8.50');
  assert.equal(await fact(figure, 'RMS error'), '0.00011');
  assert.equal(await fact(figure, 'Relative error'), '0.0054');
  await range.fill('4');
  assert.equal(await figure.locator('.gl__byte').count(), 34);
  assert.deepEqual((await texts(figure.locator('.gl__byte'))).slice(0, 4), ['34', '0e', '32', 'b6']);
  await range.fill('3');
  assert.match(await caption(), /exactly 127\./);
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gl__tablewrap')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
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
  const figure = await piece(page, 'genai-quant-block');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.gl__steptitle').innerText(), /Find the scale/);
  await context.close();
});
