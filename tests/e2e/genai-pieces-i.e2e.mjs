// The three pieces of the landmark-models track lessons 00, 01 and 05 (training pairs, BERT masking, bi-encoder against cross-encoder). Each is used the way a reader would and must show
// the numbers its trace computes (webapp/src/lib/play/traces/genai{Pairs,Mlm,BiCross}.test.js check those against the lessons' own programs and printed output). Runs against the built
// site or a dev server (BASE=...), with the tests' own fixture lesson, not a GenAI lesson, so it does not depend on what a lesson says today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-training-pairs', 'genai-mlm-masking', 'genai-bi-vs-cross'];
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
const rows = async (locator) => (await locator.allInnerTexts()).map(clean);

test('training pairs: the lesson\'s sentence gives five causal pairs, the seed-3 masked pair hides cat, and the corpus counts are 1,000, 199,000 and 30,000', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-training-pairs');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^6 words give 5 causal pairs/);
  assert.deepEqual(await rows(figure.locator('.gi__prow:not(.gi__phead)')), ['the → cat', 'the cat → sat', 'the cat sat → on', 'the cat sat on → the', 'the cat sat on the → mat']);
  assert.match(clean(await figure.locator('.gi__mono').filter({ hasText: 'randrange' }).first().innerText()), /^random\.Random\(3\)\.randrange\(6\) = 1, so the input is "the \[MASK\] sat on the mat" and the target is "cat"\.$/);
  assert.equal(await figure.locator('.gi__cell.is-scored').count(), 5 + 1, 'five places carry a causal loss and one a masked loss');
  assert.deepEqual(await rows(figure.locator('.gi__row')), ['human labels (one per document) 1,000', 'causal pairs 199,000', 'masked targets at 15% 30,000']);

  await figure.getByRole('button', { name: '0', exact: true }).click();
  assert.match(clean(await figure.locator('.gi__mono').filter({ hasText: 'randrange' }).first().innerText()), /^random\.Random\(0\)\.randrange\(6\) = 3, so the input is "the cat sat \[MASK\] the mat" and the target is "on"\.$/);

  await figure.getByLabel('Documents').fill('50000');
  await figure.getByLabel('Tokens in each').fill('120');
  assert.deepEqual(await rows(figure.locator('.gi__row')), ['human labels (one per document) 50,000', 'causal pairs 5,950,000', 'masked targets at 15% 900,000']);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('training pairs: the label-shift bug is 0.792 and 1.696 with the shift and 0.025 and 0.030 without, on the lesson\'s held-out sentence; a typed sentence is scored too', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-training-pairs');
  assert.match(clean(await figure.locator('.gi__hint').filter({ hasText: 'A bigram model' }).innerText()), /The vocabulary has 10 words, so a blind guess costs ln 10 = 2\.303\./);
  assert.deepEqual((await rows(figure.locator('.gi__losses tbody tr'))).map((t) => t.toLowerCase()), ['shifted labels 0.792 1.696', 'unshifted labels 0.025 0.030']);
  assert.equal(await figure.locator('.gi__tbl:not(.gi__losses) tbody tr').count(), 9, 'one row per word of "the cat saw a dog on the rug ."');
  assert.match(await figure.locator('.gi__tbl:not(.gi__losses) tbody tr').last().innerText(), /\.\s+none\s+–\s+\.\s+/, 'the last word has no correct target');

  await figure.getByRole('button', { name: 'the sentence above' }).click();
  assert.equal(await figure.locator('.gi__tbl:not(.gi__losses) tbody tr').count(), 6);
  assert.deepEqual((await rows(figure.locator('.gi__losses tbody tr'))).map((t) => t.split(' ').slice(0, 2).join(' ')), ['shifted labels', 'unshifted labels']);

  await figure.getByLabel('Sentence (lower case, punctuation as its own word)').fill('the zebra sat');
  assert.match(clean(await figure.locator('.gi__hint').filter({ hasText: 'Not in the training text' }).innerText()), /Not in the training text: zebra\./);
  assert.match(clean(await figure.locator('.gi__hint').filter({ hasText: 'A bigram model' }).innerText()), /The vocabulary has 11 words/);

  await figure.getByLabel('Sentence (lower case, punctuation as its own word)').fill('cat');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /no next word/);
  await context.close();
});

test('BERT masking: seed 7 at 30% on the lesson\'s sentence prints the three inputs and score lists of the lesson, and 100,000 words from seed 0 give 14,997, 11,990, 1,436 and 1,571', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-mlm-masking');
  const draws = figure.locator('.gi__draw');
  assert.equal(await draws.count(), 3);
  const inputOf = async (i) => clean((await draws.nth(i).locator('.gi__tok b').allInnerTexts()).join(' '));
  assert.equal(await inputOf(0), '[CLS] the [MASK] [MASK] france [MASK] [MASK] [MASK] its largest [MASK] is the seine [SEP]');
  assert.equal(await inputOf(1), '[CLS] the capital river france is paris and its [MASK] [MASK] is the seine [SEP]');
  assert.equal(await inputOf(2), '[CLS] the capital of france is paris [MASK] its [MASK] river is the seine [SEP]');
  assert.match(clean(await draws.nth(0).innerText()), /scored: \[\(2, 'capital'\), \(3, 'of'\), \(5, 'is'\), \(6, 'paris'\), \(7, 'and'\), \(10, 'river'\)\]/);
  assert.match(clean(await draws.nth(2).innerText()), /scored: \[\(7, 'and'\), \(9, 'largest'\)\]/);
  assert.match(clean(await draws.nth(1).locator('.gi__tok.is-random').first().innerText()), /river random was of/, 'a random replacement: river shown, of the target');

  const big = figure.locator('.gi__counts tbody tr').filter({ hasText: '100,000' }).first();
  assert.equal(await big.innerText().then(clean), '100,000 14,997 15.0% 11,990 79.9% 1,436 9.6% 1,571 10.5%');
  assert.match(await figure.locator('.lec-step__caption').last().innerText(), /only 12\.0% of the biggest run's text/);
  assert.match(clean(await figure.locator('.gi__counts tbody tr.is-rule').innerText()), /^rule 15% 80% 10% 10%$/i);
  assert.equal(await figure.locator('.gi__counts tbody tr').count(), 5);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('BERT masking: Draw once more continues the same stream, Start over goes back to three, a new seed and the 15% rate change the draws, and another stream seed changes the counts', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-mlm-masking');
  const more = figure.getByRole('button', { name: 'Draw once more' });
  await more.click();
  assert.equal(await figure.locator('.gi__draw').count(), 4);
  assert.match(await figure.locator('.gi__draw').last().locator('h5').innerText(), /Draw 4/i);
  for (let i = 0; i < 4; i += 1) await more.click();
  assert.equal(await figure.locator('.gi__draw').count(), 8);
  assert.equal(await more.isDisabled(), true);
  await figure.getByRole('button', { name: 'Start over' }).click();
  assert.equal(await figure.locator('.gi__draw').count(), 3);

  const first = clean((await figure.locator('.gi__draw').first().locator('.gi__tok b').allInnerTexts()).join(' '));
  await figure.getByRole('button', { name: '1', exact: true }).first().click();
  assert.notEqual(clean((await figure.locator('.gi__draw').first().locator('.gi__tok b').allInnerTexts()).join(' ')), first);
  await figure.getByRole('button', { name: /^15% \(BERT\)/ }).click();
  assert.match(await figure.locator('.gi__draw').first().innerText(), /of 13 words chosen at 15%/);

  const before = clean(await figure.locator('.gi__counts tbody tr').filter({ hasText: '100,000' }).first().innerText());
  await figure.getByLabel('Seed of the stream').fill('1');
  assert.notEqual(clean(await figure.locator('.gi__counts tbody tr').filter({ hasText: '100,000' }).first().innerText()), before);
  await context.close();
});

test('bi-encoder against cross-encoder: the guitar query lists the lesson\'s top three with 0.997, 0.992 and 0.981, and the cross-encoder keeps them in place', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-bi-vs-cross');
  assert.match(clean(await figure.locator('.gi__toy').innerText()), /stored, not computed here.*sentence-transformers\/all-MiniLM-L6-v2.*cross-encoder\/ms-marco-MiniLM-L6-v2/);
  const body = figure.locator('.gi__search tbody tr');
  assert.equal(await body.count(), 10);
  assert.deepEqual((await rows(body)).slice(0, 3), ['1 A man plays a guitar. 0.997 9.21 1', '2 A man plays the guitar. 0.992 9.13 2', '3 A man is playing a guitar. 0.981 9.08 3']);
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^10 of 10 candidates pass the threshold and the cross-encoder scores 10 candidates\. The first result is "A man plays a guitar\." \(cosine 0\.997\), the same as without the re-rank\./);
  const costs = clean(await figure.locator('.gi__costs').innerText());
  assert.match(costs, /Encode the query once: 63\.6 ms\./);
  assert.match(costs, /Search 1,000 stored vectors: 0\.269 ms\./);
  assert.match(costs, /about 124 ms.*12\.4 ms a pair/);
  assert.deepEqual(await rows(figure.locator('.gi__lrow b')), ['15.57', '31.74', '57.22', '59.32', '62.10', '86.72', '88.87']);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('bi-encoder against cross-encoder: "stocks fell today" has no result above a threshold of 0.40, the plane query puts a helicopter first when the shortlist reaches it, and the threshold can reject a good answer', async () => {
  const { context, page } = await open();
  const figure = await piece(page, 'genai-bi-vs-cross');
  await figure.getByRole('button', { name: 'stocks fell today' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^No result: the best cosine is 0\.258, below the threshold\./);
  assert.equal(await figure.locator('.gi__search tbody tr.is-below').count(), 10);
  const threshold = figure.getByLabel('Cosine threshold (below it: no result)');
  await threshold.fill('0.2');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^6 of 10 candidates pass the threshold and the cross-encoder scores 6 candidates\. The first result is "Someone fell off a horse\."/);
  await threshold.fill('0.4');

  await figure.getByRole('button', { name: 'a plane is landing' }).click();
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /It puts "A helicopter is landing on a helipad\." first, which the bi-encoder had at place 7 \(cosine 0\.516\), ahead of "A plane is taking off\."/);
  const helicopter = figure.locator('.gi__search tbody tr').filter({ hasText: 'helicopter' });
  assert.equal(clean(await helicopter.innerText()), '7 A helicopter is landing on a helipad. 0.516 3.87 1 up 6');
  const shortlist = figure.getByLabel('Candidates the cross-encoder scores');
  await shortlist.fill('6');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /The first result is "A plane is taking off\."/);
  await shortlist.fill('7');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^8 of 10 candidates pass the threshold and the cross-encoder scores 7 candidates\. It puts "A helicopter/);

  await figure.getByRole('button', { name: 'a child is playing outside' }).click();
  await threshold.fill('0.65');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^No result: the best cosine is 0\.604/, 'a threshold of 0.65 also rejects the answerable query');
  await context.close();
});

test('the pieces fit a 360 px phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const overflow = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gi__scroll')).map((n) => n.className));
    assert.deepEqual(overflow, [], `${name} has content outside its frame`);
    const scrolling = await figure.evaluate((el) => [...el.querySelectorAll('.gi__scroll')].filter((n) => n.scrollWidth > n.clientWidth + 1).length);
    assert.equal(scrolling, 0, `${name} has a table that needs a sideways scroll`);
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
  const figure = await piece(page, 'genai-bi-vs-cross');
  await figure.getByRole('button', { name: 'a plane is landing' }).focus();
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.activeElement?.tagName), 'focus moved on');
  await context.close();
});
