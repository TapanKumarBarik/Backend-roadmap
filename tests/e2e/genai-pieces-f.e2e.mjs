// The three pieces of the Transformer architecture track lessons 09, 12 and 13 (the position shuffle, the SwiGLU stepper, the LayerNorm against RMSNorm piece). Each is used the way a
// reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genai{Position,Swiglu,Norm}.test.js check those against the lessons' own programs). Runs against
// the built site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-position-shuffle', 'genai-swiglu', 'genai-norm'];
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
/** The text of the count row of a layer in the table of orderings: "Causal mask 120 120". */
const countRow = async (figure, layer) => clean(await figure.locator('.gf__crow').filter({ hasText: layer }).first().innerText());
/** The value shown under a label in a row of meters. */
const meter = (figure, label) => figure.locator('.gf__meter').filter({ has: figure.page().locator('dt', { hasText: new RegExp(`^${label}$`, 'i') }) }).locator('dd').innerText();
/** The text of one row of the LayerNorm/RMSNorm table, from its row header. */
const outRow = async (figure, label) => (await figure.locator('.gf__orow').filter({ has: figure.page().locator('[role=rowheader]', { hasText: new RegExp(`^${label}$`) }) }).locator('[role=cell]').allInnerTexts()).map(clean);

test('position shuffle: man and bites and dog reversed give the same vectors with nothing extra (a difference of rounding at most), but 1.681 apart with position vectors; the lesson counts 1, 6, 3, 6 of 6 orderings', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-position-shuffle');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /This is the written order/);
  assert.equal(await figure.locator('.gf__card').count(), 3);

  await figure.getByRole('button', { name: 'Reverse' }).click();
  assert.equal(await figure.locator('.gf__sr').innerText(), 'Sentence now: man bites dog');
  assert.equal(await figure.locator('.gf__card.is-same').count(), 3, 'bare attention only moves the rows');
  const man = figure.locator('.gf__card').filter({ hasText: 'man' }).first();
  assert.match(await man.innerText(), /\[-0\.106, 0\.394, 1\.284, -1\.783\]/);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /Every word got the vector it had in the written order/);

  await figure.getByRole('button', { name: 'Position vectors' }).click();
  assert.equal(await figure.locator('.gf__card.is-diff').count(), 3);
  assert.match(clean(await man.innerText()), /differs by 1\.681/);
  assert.match(await man.innerText(), /\[-1\.247, -0\.244, 1\.270, -1\.586\]/, 'as the object in the written order');
  assert.match(await man.innerText(), /\[-0\.387, 0\.011, -0\.068, 0\.095\]/, 'as the subject in this ordering');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /3 of 3 words got a different vector/);

  assert.match(await countRow(figure, 'Nothing extra'), /^Nothing extra 1 6$/);
  assert.match(await countRow(figure, 'Causal mask'), /^Causal mask 6 6$/);
  assert.match(await countRow(figure, 'Distance penalty'), /^Distance penalty \|i − j\| 3 6$/);
  assert.match(await countRow(figure, 'Signed penalty'), /^Signed penalty \(i − j\) 6 6$/);
  assert.match(await countRow(figure, 'Position vectors'), /^Position vectors 6 6$/);

  await figure.getByRole('button', { name: '+ loudly' }).click();
  assert.match(await figure.locator('.gf__sr').innerText(), /^Sentence now: /);
  assert.equal(await figure.locator('.gf__card').count(), 5);
  assert.match(await countRow(figure, 'Nothing extra'), /^Nothing extra 1 120$/);
  assert.match(await countRow(figure, 'Causal mask'), /^Causal mask 120 120$/);
  assert.match(await countRow(figure, 'Distance penalty'), /^Distance penalty \|i − j\| 60 120$/);
  assert.match(await countRow(figure, 'Position vectors'), /^Position vectors 120 120$/);
  assert.match(await figure.locator('.gf__hint').last().innerText(), /1, 120, 60 and 120 for five/);

  await figure.getByRole('button', { name: '+ today' }).click();
  assert.match(await countRow(figure, 'Distance penalty'), /^Distance penalty \|i − j\| 12 24$/);
  assert.match(await countRow(figure, 'Position vectors'), /needs a longer table/);
  assert.equal(await figure.locator('.gf__card').count(), 0, 'the program stops: a 3-row table has nothing for a 4th word');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /IndexError/);
  assert.ok((await figure.locator('.lec-step__caption').getAttribute('class')).includes('is-bad'));
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('position shuffle: the slider walks the orderings in the order Python lists them, and Shuffle always moves to a different one', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-position-shuffle');
  const slider = figure.locator('input[type=range]');
  assert.equal(await slider.getAttribute('max'), '6');
  await slider.fill('2');
  assert.equal(await figure.locator('.gf__sr').innerText(), 'Sentence now: dog man bites');
  await slider.fill('6');
  assert.equal(await figure.locator('.gf__sr').innerText(), 'Sentence now: man bites dog');
  await figure.getByRole('button', { name: 'As written' }).click();
  assert.equal(await figure.locator('.gf__sr').innerText(), 'Sentence now: dog bites man');
  await figure.getByRole('button', { name: 'Shuffle' }).click();
  assert.notEqual(await figure.locator('.gf__sr').innerText(), 'Sentence now: dog bites man');
  await figure.getByRole('button', { name: 'Causal mask' }).click();
  assert.equal(await figure.locator('.gf__crow.is-chosen').count(), 1);
  await context.close();
});

test('SwiGLU: the lesson token (1, -1) goes gate (1, -1, -2), SiLU (0.7311, -0.2689, -0.2384), up (1, 1, -1), hidden (0.7311, -0.2689, 0.2384), output (0.9695, -0.0305); swapped it gives (1.2689, -0.1932)', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-swiglu');
  const next = figure.getByRole('button', { name: /Next/ });
  const flow = async () => (await figure.locator('.gf__frow:not(.is-later)').allInnerTexts()).map(clean);
  assert.deepEqual(await flow(), ['x 1 -1']);
  await next.click();
  assert.deepEqual((await flow()).at(-1), 'x W gate 1 -1 -2');
  assert.match(await figure.locator('.gf__mat').innerText(), /W gate/);
  await next.click();
  assert.deepEqual((await flow()).at(-1), 'SiLU(x W gate) 0.7311 -0.2689 -0.2384');
  await next.click();
  assert.deepEqual((await flow()).at(-1), 'x W up 1 1 -1');
  await next.click();
  assert.deepEqual((await flow()).at(-1), 'SiLU(gate) × up 0.7311 -0.2689 0.2384');
  await next.click();
  assert.deepEqual((await flow()).at(-1), 'hidden W down 0.9695 -0.0305');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /give the output \(0\.9695, -0\.0305\)/);
  assert.match(clean(await figure.locator('.gf__cmp.is-chosen').innerText()), /^correct \(0\.9695, -0\.0305\)$/);

  await figure.getByLabel(/Swap the gate and up matrices/).check();
  assert.deepEqual((await flow()).at(-1), 'hidden W down 1.2689 -0.1932');
  assert.match(clean(await figure.locator('.gf__cmp.is-chosen').innerText()), /^with the swap \(1\.2689, -0\.1932\)$/);
  assert.match(await figure.locator('.gb__hint, .gf__hint').filter({ hasText: 'Swapped' }).first().innerText(), /Nothing fails; the numbers are wrong/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('SwiGLU: the weights of Llama 3 8B are 58,720,256 a matrix and 176,160,768 a layer, 70.2% of 8,030,261,248; GPT-2 small is 4,722,432 a layer and 45.5% of 124,439,808; the hidden state is 1.75 GiB', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-swiglu');
  const params = clean(await figure.locator('.gf__params').innerText());
  assert.match(params, /58,720,256/);
  assert.match(params, /176,160,768/);
  assert.match(params, /41,943,040/);
  assert.match(params, /8,030,261,248/);
  assert.match(params, /70\.2%/);
  assert.match(await figure.getByRole('status').filter({ hasText: 'published width' }).innerText(), /Llama 3 8B count: the feed-forward network is 70\.2%/);
  assert.match(clean(await figure.locator('.gf__hint').filter({ hasText: 'GiB' }).innerText()), /one hidden tensor in 16-bit is 1\.75 GiB, the gate and up together 3\.50 GiB.*0\.44 GiB/);

  await figure.getByRole('button', { name: /GPT-2 small/ }).click();
  const gpt = clean(await figure.locator('.gf__params').innerText());
  assert.match(gpt, /4,722,432/);
  assert.match(gpt, /2,362,368/);
  assert.match(gpt, /124,439,808/);
  assert.match(gpt, /45\.5%/);

  await figure.getByRole('button', { name: /Llama 3 8B/ }).click();
  await figure.getByLabel('Use the gated form (3 matrices)').uncheck();
  assert.match(await figure.getByRole('status').filter({ hasText: 'what-if' }).innerText(), /a what-if on Llama 3 8B/);
  assert.match(clean(await figure.locator('.gf__params').innerText()), /117,440,512/, 'two matrices of 14,336 x 4,096');
  await context.close();
});

test('norm: x = (2, -1, 3, -2) has mean 0.5, variance 4.25 and mean square 4.5; LayerNorm gives 0.7276 -0.7276 1.2127 -1.2127 and RMSNorm 0.9428 -0.4714 1.4142 -0.9428; adding 100 changes only RMSNorm', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-norm');
  assert.equal(await meter(figure, 'Mean'), '0.5');
  assert.equal(await meter(figure, 'Variance'), '4.25');
  assert.equal(await meter(figure, 'Mean square'), '4.5');
  assert.deepEqual(await outRow(figure, 'Output'), ['0.7276 -0.7276 1.2127 -1.2127', '0.9428 -0.4714 1.4142 -0.9428']);
  assert.deepEqual(await outRow(figure, 'Mean of the output'), ['0', '0.2357']);
  assert.deepEqual(await outRow(figure, 'Mean square of the output'), ['1', '1']);
  assert.match(await figure.locator('.gf__hint').filter({ hasText: 'RMSNorm does not subtract the mean' }).innerText(), /The mean is 5\.6% of what it divides by/);

  await figure.getByLabel('Add to every number').fill('3'); // + 100
  assert.deepEqual(await outRow(figure, 'Output'), ['0.7276 -0.7276 1.2127 -1.2127', '1.0147 0.9849 1.0247 0.9749']);
  await figure.getByLabel('Add to every number').fill('5'); // + 100,000
  assert.match((await outRow(figure, 'Output'))[1], /^1 1 1 1$/);
  await figure.getByLabel('Add to every number').fill('0');

  await figure.getByLabel('Multiply x by').fill('6'); // 0.001
  assert.deepEqual(await outRow(figure, 'Length of the output'), ['1.0922', '1.1142']);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /length 1\.0922, not 2/);
  await figure.getByRole('button', { name: /1e-12 \(BERT\)/ }).click();
  assert.deepEqual(await outRow(figure, 'Length of the output'), ['2', '2']);
  await figure.getByRole('button', { name: /1e-5 \(GPT-2/ }).click();
  await figure.getByLabel('Multiply x by').fill('2');

  await figure.getByLabel('Learned scale γ').fill('2');
  await figure.getByLabel(/Learned shift β/).fill('1');
  assert.equal((await outRow(figure, 'Output'))[0], '2.4552 -0.4552 3.4254 -1.4254');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('norm: 5, 5, 5, 5 is 0, 0, 0, 0 for LayerNorm and 1, 1, 1, 1 for RMSNorm; epsilon 0 makes it 0 / 0; a stream with a 300 in it overflows float16 squares', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-norm');
  await figure.getByRole('button', { name: '5, 5, 5, 5' }).click();
  assert.deepEqual(await outRow(figure, 'Output'), ['0 0 0 0', '1 1 1 1']);
  assert.match(await figure.locator('.lec-step__caption').innerText(), /RMSNorm gives 1/);
  await figure.getByRole('button', { name: '0 (none)' }).click();
  assert.deepEqual((await outRow(figure, 'Output'))[0], 'NaN NaN NaN NaN');
  assert.match(await figure.locator('.lec-step__caption').innerText(), /^NaN: 0 divided by 0/);
  await figure.getByRole('button', { name: /1e-5 \(GPT-2/ }).click();
  await figure.getByRole('button', { name: "The lesson's x" }).click();

  await figure.getByLabel('Replace one number by a huge one').check();
  await figure.getByLabel('Its size').fill('3'); // 300
  assert.equal(await figure.locator('.gf__resbox').isVisible(), true);
  const text = clean(await figure.locator('.gf__hint').filter({ hasText: 'float16' }).innerText());
  assert.match(text, /300² = 90,000 is above it, so the square is inf/);
  assert.match(text, /1e-8 is exactly 0 while 1e-5 survives/);
  const rms = (await outRow(figure, 'Output'))[1].split(' ').map(Number);
  assert.ok(Math.abs(rms[2] - 2) < 0.001, 'the huge entry comes out near 2');
  assert.ok([rms[0], rms[1], rms[3]].every((v) => Math.abs(v) < 0.02), 'the others come out near 0');
  await figure.getByLabel('Its size').fill('0'); // 10
  assert.match(clean(await figure.locator('.gf__hint').filter({ hasText: 'float16' }).innerText()), /10² = 100 still fits in float16/);
  await context.close();
});

test('the pieces fit a 360 px phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the pieces work with reduced motion', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-position-shuffle');
  await figure.getByRole('button', { name: 'Causal mask' }).focus();
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.activeElement?.tagName), 'focus moved on');
  await context.close();
});
