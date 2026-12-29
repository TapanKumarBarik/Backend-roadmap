// The four pieces of the Retrieval-Augmented Generation track lessons 06, 07, 10 and 12 (BM25 on four documents, rank fusion against score fusion, a token budget packed chunk by chunk, the six
// retrieval metrics). Each is used the way a reader would and must show the numbers its trace computes (webapp/src/lib/play/traces/genaiRag{Bm25,Fusion,Budget,Metrics}.test.js check those against
// the lessons' own programs). Runs against the built site or a dev server (BASE=...), with the tests' own fixture lesson, so it does not depend on what a lesson says today. The pieces must be
// registered (registry.js, blurbs.js, pieces.js, mount.js) for it to find them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchBrowser, openFixtureLesson } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const NAMES = ['genai-rag-bm25', 'genai-rag-fusion', 'genai-rag-budget', 'genai-rag-metrics'];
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

test('BM25: the worked example ranks d4 1.8976, d1 1.7996, d2 0.4032 and leaves d3 out; k1 0 ties d1 and d4; the saturation limit is k1 + 1', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-rag-bm25');
  const caption = figure.locator('[role="status"]');
  assert.equal(clean(await caption.innerText()), 'Query "early cancellation fee" at k1 = 1.2, b = 0.75: d4 1.8976, d1 1.7996, d2 0.4032. d3 shares no term with the query, so it is not scored.');
  const tables = figure.locator('.gy__table');
  assert.match(clean(await tables.nth(1).innerText()), /early df 2 of 4, idf 0\.6931 0\.7157 tf 1 - - 0\.8075 tf 2/);
  assert.match(clean(await tables.nth(1).innerText()), /fee df 3 of 4, idf 0\.3567 0\.3683 tf 1 0\.4032 tf 1 - 0\.2826 tf 1/);
  assert.match(clean(await tables.nth(2).innerText()), /^tf Factor Share of the limit 1 1\.000 45\.5% 2 1\.375 62\.5% 3 1\.571 71\.4% 5 1\.774 80\.6% 10 1\.964 89\.3% 50 2\.148 97\.7% 1000 2\.197 99\.9%$/);
  assert.match(clean(await tables.nth(3).innerText()), /^Document tokens Factor 50 1\.886 225 1\.571 900 0\.957$/);

  await figure.getByRole('button', { name: 'k1 0: only whether the word is there' }).click();
  assert.match(clean(await caption.innerText()), /^Query "early cancellation fee" at k1 = 0\.0, b = 0\.75: d1 1\.7430, d4 1\.7430, d2 0\.3567\./);
  await figure.getByLabel('k1, how fast a repeated word saturates').fill('50');
  assert.match(clean(await tables.nth(2).innerText()), /5 3\.000 50\.0% 10 4\.000 66\.7% 50 5\.455 90\.9% 1000 5\.970 99\.5%/);
  await figure.getByRole('button', { name: 'b 1: full length discount' }).click();
  assert.match(clean(await tables.nth(3).innerText()), /^Document tokens Factor 50 2\.\d{3} 225 1\.571 900 0\.\d{3}$/);
  await figure.getByLabel('Query (any words)').fill('refunds');
  assert.match(clean(await caption.innerText()), /: d3 \d\.\d{4}\. d1, d2, d4 share no term with the query, so they are not scored\.$/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('fusion: at k = 60 B wins by 0.0005 while the convex mix at 0.5 puts A first (0.6190); alpha 0.8 puts B first (0.8443); the stuffed page F takes the mix', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-rag-fusion');
  const caption = figure.locator('[role="status"]');
  assert.equal(clean(await caption.innerText()), 'k = 60: reciprocal rank fusion puts B first (0.0325). alpha = 0.50: the convex combination puts A first (0.6190). The two merges disagree.');
  const tables = figure.locator('.gy__table');
  assert.match(clean(await tables.nth(1).innerText()), /^Place Chunk Score 1 first B 0\.0325 2 A 0\.0320 3 C 0\.0320 4 D 0\.0315 5 E 0\.0308$/);
  assert.match(clean(await tables.nth(2).innerText()), /^Place Chunk Score 1 first A 0\.6190 2 B 0\.6107 3 C 0\.4881 4 D 0\.3417 5 E 0\.0000$/);
  assert.match(clean(await figure.innerText()), /B leads A by 0\.0005\./);

  await figure.getByRole('button', { name: 'k = 1', exact: true }).click();
  assert.match(clean(await tables.nth(1).innerText()), /1 first B 0\.8333 2 A 0\.7000 3 C 0\.5833 4 D 0\.4500 5 E 0\.3333/);
  await figure.getByRole('button', { name: 'alpha = 0.8' }).click();
  assert.match(clean(await tables.nth(2).innerText()), /1 first B 0\.8443 2 C 0\.6524 3 D 0\.4224 4 A 0\.3905 5 E 0\.0000/);
  assert.match(clean(await caption.innerText()), /The two merges agree\.$/);
  await figure.getByRole('button', { name: 'alpha = 0.5' }).click();
  await figure.getByRole('button', { name: /Add the stuffed page F/ }).click();
  assert.match(clean(await tables.nth(2).innerText()), /1 first F 0\.5476 2 B 0\.5387 3 C 0\.4185 4 A 0\.2940 5 D 0\.2743 6 E 0\.0000/);
  assert.match(clean(await tables.nth(0).innerText()), /A 14\.0 \(2\) 0\.55 \(4\) 0\.350 0\.238/);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the budget: 140 tokens with a loop that stops keeps 3 chunks (121), the loop that skips keeps 4 (136) and lets in the draft; the status filter drops it', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-rag-budget');
  const caption = figure.locator('.lec-step__caption').first();
  assert.match(clean(await caption.innerText()), /^Nothing is read yet\. The budget is 140 tokens/);
  await next(figure, 3);
  assert.match(clean(await caption.innerText()), /^Rank 3, changelog\.md:2: 40 tokens \+ 4 = 44, and 63 are left, so it fits and is kept\. 121 of 140 tokens used\.$/);
  await next(figure, 1);
  assert.match(clean(await caption.innerText()), /^Rank 4, plans\.md:1: it costs 27 and only 19 are left, so it does not fit\. This loop skips it and looks at the next chunk\. 121 of 140 used\.$/);
  await next(figure, 6);
  assert.match(clean(await caption.innerText()), /Done: 4 chunks and 136 of 140 tokens\. The draft that says every plan has a 0 percent early cancellation fee is in the prompt/);
  assert.match(clean(await figure.locator('.gy__fact').innerText()), /Tokens used 136 of 140 Chunks kept: 4/);

  await figure.getByRole('button', { name: 'Stop at the first chunk that does not fit' }).click();
  assert.match(clean(await caption.innerText()), /Done: 3 chunks and 121 of 140 tokens\.$/);
  await figure.getByRole('button', { name: 'Skip it and keep filling' }).click();
  await figure.getByRole('button', { name: /Drop chunks of a draft document first/ }).click();
  assert.doesNotMatch(clean(await caption.innerText()), /draft that says/);
  assert.match(clean(await figure.locator('.gy__table tbody tr').nth(5).innerText()), /billing_v1_DRAFT\.md:1 .* dropped: draft/);
  assert.match(clean(await figure.locator('.gy__table').last().innerText()), /retention\.md:2 stop would need 24, budget left 2/);
  assert.match(clean(await figure.innerText()), /5 chunks kept for 158 of 160 tokens, 3 dropped before packing, 2 tokens left when the next chunk needed 24\. The assembled prompt measured 237 tokens\./);
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the metrics: runs A and B agree on five rows and split on nDCG (0.692 and 0.905 at k = 3); at k = 5 average precision also splits (0.756, 0.806); the slice gate fails on sku', async () => {
  const { context, page, problems } = await open();
  const figure = await piece(page, 'genai-rag-metrics');
  const caption = figure.locator('[role="status"]').first();
  assert.equal(clean(await caption.innerText()), 'At k = 3 your run has hit rate 1, recall 0.667, precision 0.667, reciprocal rank 1.000, average precision 0.556 and nDCG 0.692. Runs A and B differ only on nDCG (3 of 3 conventions) and agree on the other 5 rows.');
  const tables = figure.locator('.gy__table');
  assert.match(clean(await tables.nth(0).innerText()), /nDCG, gain 2\^g - 1 0\.692 0\.692 0\.905 differ/i);
  assert.match(clean(await tables.nth(0).innerText()), /nDCG, gain g \(trec_eval\) 0\.735 0\.735 0\.840 differ/i);
  assert.match(clean(await tables.nth(0).innerText()), /nDCG, the 2002 paper 0\.691 0\.691 0\.757 differ/i);
  assert.match(clean(await tables.nth(1).innerText()), /1 d4 2 3 3\.000 2 d9 0 0 0\.000 3 d1 3 7 3\.500/);
  assert.match(clean(await figure.innerText()), /DCG = 6\.500; the best possible order gives 9\.393; nDCG = 6\.500 \/ 9\.393 = 0\.692\./);

  await figure.getByRole('button', { name: 'Load run B' }).click();
  assert.match(clean(await caption.innerText()), /nDCG 0\.905\./);
  await figure.getByLabel('k, the cutoff').fill('5');
  assert.match(clean(await caption.innerText()), /^At k = 5 your run has hit rate 1, recall 1\.000, precision 0\.600, reciprocal rank 1\.000, average precision 0\.806 and nDCG 0\.951\. Runs A and B differ on average precision, nDCG/);
  await figure.getByRole('button', { name: 'Move d9 down' }).click();
  assert.match(clean(await caption.innerText()), /average precision 0\.917 and nDCG 0\.993/);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Move d9 down', 'focus stays with the document that moved');
  await figure.getByLabel('Grade of d1').selectOption('1');
  assert.match(clean(await caption.innerText()), /nDCG 0\.805/);

  const verdict = figure.locator('.gy__verdict');
  assert.equal(clean(await verdict.innerText()), 'Gate: FAIL on sku. The change is blocked.');
  assert.match(clean(await tables.last().innerText()), /prose 80 0\.750 0\.900 \+0\.150 sku 20 0\.900 0\.400 -0\.500/);
  assert.match(clean(await tables.last().innerText()), /all 100 0\.780 0\.800 \+0\.020/);
  await figure.getByLabel(/SKU queries with a hit after the change/).fill('18');
  assert.equal(clean(await verdict.innerText()), 'Gate: pass. No slice dropped by more than 0.03.');
  assert.deepEqual(problems, [], 'nothing the browser objected to');
  await context.close();
});

test('the pieces fit a phone and the page does not scroll sideways', async () => {
  const { context, page } = await open(360);
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const box = await figure.boundingBox();
    assert.ok(box.width <= 360, `${name} is ${box.width}px wide`);
    const outside = await figure.evaluate((el) => [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !n.closest('.gy__tablewrap')).map((n) => n.className));
    assert.deepEqual(outside, [], `${name} has content outside its frame`);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'the page does not scroll sideways');
  await context.close();
});

test('every control has a name a keyboard user can find, and the packing can be stepped with the arrow keys', async () => {
  const { context, page } = await open();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const name of NAMES) {
    const figure = await piece(page, name);
    const unnamed = await figure.evaluate((el) => [...el.querySelectorAll('button, input, select, textarea')].filter((n) => !(n.textContent.trim() || n.getAttribute('aria-label') || n.labels?.length)).length);
    assert.equal(unnamed, 0, `${name} has a control with no name`);
  }
  const figure = await piece(page, 'genai-rag-budget');
  await figure.locator('.lec-step__stage').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await figure.locator('.lec-step__caption').first().innerText(), /^Rank 2, plans\.md:3: 37 tokens \+ 4 = 41/);
  await context.close();
});
