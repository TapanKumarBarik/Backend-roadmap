// The practice problem map (/practice/problem-map/): the program's lectures in order and numbered, each opening to its problems in the order its days set them; filters that live in the
// address; a problem on the site is a link to it; the Practice Center leads to the page. Runs against the built site (npm run preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerApiInProcess, launchBrowser, openPage } from './support.mjs';
import { loadProblemMap, loadProgram, buildProgram } from '../../scripts/lib/problemMap.mjs';
import practiceContent from '../../api/generated/practice-content.json' with { type: 'json' };

const PAGE = '/practice/problem-map/';
const map = loadProblemMap();
const program = buildProgram(map, loadProgram());
const lectures = program.tracks.flatMap((t) => t.lectures).filter((l) => l.problems.length);
const onSite = map.problems.filter((p) => p.status === 'exists');
const two = (n) => String(n).padStart(2, '0');

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

async function open(query = '', options = {}) {
  const { context, page, goto, problems } = await openPage(browser, PAGE + query, { withCsp: true, width: 1280, height: 900, ...options });
  await answerApiInProcess(context, { email: null });
  await goto();
  await page.locator('.pm-mod').first().waitFor({ state: 'attached' }); // attached, not visible: with a filter in the address the first lecture may be hidden
  return { context, page, problems };
}
const count = (page) => page.locator('#pm-count').innerText();
const unique = (page) => page.evaluate(() => new Set([...document.querySelectorAll('.pm-item:not([hidden])')].map((el) => el.dataset.slug)).size);

test('the lectures come in the order of the program, numbered in sequence, and one opens to its problems in the order its days set them', async () => {
  const { context, page, problems } = await open();
  assert.equal(await count(page), `Showing all ${map.problems.length} problems`);
  const idx = await page.locator('.pm-lecture .pm-idx').allInnerTexts();
  assert.deepEqual(idx.slice(0, lectures.length), lectures.map((_, i) => two(i + 1)), 'numbered 01, 02, 03 ... with no gap');
  const titles = await page.locator('.pm-lecture .pm-mtitle').allInnerTexts();
  assert.deepEqual(titles.slice(0, lectures.length), lectures.map((l) => l.title), 'the titles are the program\'s, in its order');
  assert.ok(await page.locator('.pm-lecture:first-child .pm-code').first().innerText().then((t) => /^Days? \d+/.test(t)), 'each says which day it is');

  const second = page.locator('.pm-mod').nth(1);
  assert.equal(await second.evaluate((d) => d.open), false, 'a lecture starts closed');
  await second.locator('summary').click();
  assert.equal(await second.evaluate((d) => d.open), true);
  assert.deepEqual(await second.locator('.pm-title').allInnerTexts(), lectures[1].problems.map((e) => e.problem.title), 'its problems, in the order its days set them');
  assert.deepEqual(await second.locator('.pm-n').allInnerTexts(), lectures[1].problems.map((_, i) => String(i + 1)), 'numbered from 1');
  assert.equal(await second.locator('.pm-count').innerText(), String(lectures[1].problems.length), 'and the row says how many');

  await page.locator('.pm-open-all').click();
  assert.equal(await page.locator('.pm-mod:not([open])').count(), 0, 'Open all opens every lecture');
  await page.locator('.pm-close-all').click();
  assert.equal(await page.locator('.pm-mod[open]').count(), 0, 'Close all closes them');
  assert.deepEqual(problems.filter((p) => !/502|Failed to load resource/.test(p)), [], 'nothing is blocked by the real policy');
  await context.close();
});

test('no working note of the people who fill the map in reaches the page', async () => {
  const { context, page } = await open();
  const text = await page.locator('main').innerText();
  assert.doesNotMatch(text, /not visible|only the title is visible|Need more info/i);
  await context.close();
});

test('a filter leaves only the problems that match, opens the lectures they are in, and lives in the address', async () => {
  const { context, page } = await open();
  await page.locator('select[data-filter="status"]').selectOption('exists');
  assert.equal(await count(page), `Showing ${onSite.length} of ${map.problems.length} problems`);
  assert.equal(await unique(page), onSite.length);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.pm-lecture:not([hidden]) .pm-mod')].every((d) => d.open)), true, 'the lectures that have a match are open');
  assert.ok((await page.locator('.pm-track:not([hidden])').count()) < program.tracks.length, 'a track with no match is hidden');
  assert.match(page.url(), /\?status=exists$/);

  await page.locator('select[data-filter="topic"]').selectOption('arrays-and-hashing');
  await page.locator('select[data-filter="difficulty"]').selectOption('Medium');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.pm-item:not([hidden])')].map((el) => [el.dataset.topic, el.dataset.difficulty, el.dataset.status]));
  assert.ok(rows.every(([t, d, s]) => t === 'arrays-and-hashing' && d === 'Medium' && s === 'exists'), 'every row that is left matches every filter');

  await page.locator('#pm-search').fill('zzzzzzzz nothing');
  assert.equal(await page.locator('#pm-empty').isVisible(), true, 'and it says when nothing matches');
  await page.locator('.pm-clear').click();
  assert.equal(await count(page), `Showing all ${map.problems.length} problems`);
  assert.equal(new URL(page.url()).search, '', 'the address holds no filter when there is none');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.pm-mod')].filter((d) => d.open).length), 0, 'the lectures the filter opened are closed again');

  await page.locator('#pm-search').fill('two sum');
  assert.ok((await unique(page)) >= 1, 'a search finds a problem by a word of its title');
  await context.close();
});

test('a problem on the site is a link to its page, one still to come is not, and a shared address applies its filters and opens its lecture', async () => {
  const { context, page } = await open('?status=exists');
  const links = await page.locator('a.pm-title').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  assert.ok(links.length >= onSite.length, 'every problem on the site has a link (one that comes back has two)');
  assert.ok(links.every((href) => /^\/practice\/code\/[a-z0-9-]+\/$/.test(href)));
  await page.locator('.pm-open-all').click();
  const first = onSite[0];
  assert.equal(await page.locator(`.pm-item[data-slug="${first.slug}"] a.pm-title`).first().getAttribute('href'), `/practice/code/${first.existing_slug}/`);
  await page.locator(`.pm-item[data-slug="${first.slug}"] a.pm-title`).first().click();
  await page.waitForURL(new RegExp(`/practice/code/${first.existing_slug}/$`));
  // the problem's own page (a screen of the app) shows its title
  // (the map may name it differently: "Consistent Hashing" is the page "Consistent Hash Ring")
  await page.waitForFunction((title) => document.body.innerText.toLowerCase().includes(title), practiceContent.code[first.existing_slug].title.toLowerCase(), { timeout: 20000 });
  await context.close();

  const soon = await open('?topic=graphs-and-backtracking&difficulty=Hard');
  assert.equal(await soon.page.locator('select[data-filter="topic"]').inputValue(), 'graphs-and-backtracking');
  assert.equal(await soon.page.locator('select[data-filter="difficulty"]').inputValue(), 'Hard');
  const visible = await soon.page.evaluate(() => ({ links: document.querySelectorAll('.pm-item:not([hidden]) a.pm-title').length, onSite: document.querySelectorAll('.pm-item:not([hidden])[data-status="exists"]').length, rows: document.querySelectorAll('.pm-item:not([hidden])').length }));
  assert.ok(visible.rows > 0 && visible.rows > visible.onSite, 'the filter leaves problems that are still to come');
  assert.equal(visible.links, visible.onSite, 'only the ones on the site are links');
  await soon.context.close();

  const deep = await open('#lecture-3');
  assert.equal(await deep.page.locator('#lecture-3').evaluate((d) => d.open), true, 'a link to a lecture opens it');
  await deep.context.close();
});

test('on a phone nothing runs off the screen, and the Practice Center leads to the page', async () => {
  const phone = await open('', { width: 400, height: 800 });
  await phone.page.locator('.pm-mod').nth(1).locator('summary').click();
  assert.equal(await phone.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'the page does not scroll sideways');
  await phone.context.close();

  const { context, page, goto } = await openPage(browser, '/practice/', { width: 1280, height: 900 });
  await answerApiInProcess(context, { email: null });
  await goto();
  const card = page.locator('a.tl-card[href="/practice/problem-map/"]');
  await card.waitFor();
  await card.click();
  await page.waitForURL(/\/practice\/problem-map\/$/);
  assert.equal(await page.getByRole('heading', { level: 1 }).innerText(), 'Practice problem map');
  await context.close();
});
