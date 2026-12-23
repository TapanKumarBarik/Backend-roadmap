// The practice problem map (/practice/problem-map/): a block for every lecture of the program, in order and numbered; a block opens that lecture's own view (its notes, still to come,
// and its questions in the order its days set them) and back leads to the blocks where they were; filters that live in the address; a problem on the site is a link to it; the
// Practice Center leads to the page. Runs against the built site (npm run preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerApiInProcess, launchBrowser, openPage } from './support.mjs';
import { loadProblemMap, loadProgram, buildProgram } from '../../scripts/lib/problemMap.mjs';
import practiceContent from '../../api/generated/practice-content.json' with { type: 'json' };

const PAGE = '/practice/problem-map/';
const map = loadProblemMap();
const program = buildProgram(map, loadProgram());
const all = program.tracks.flatMap((t) => t.lectures);
const withProblems = all.filter((l) => l.problems.length);
const onSite = map.problems.filter((p) => p.status === 'exists');
const two = (n) => String(n).padStart(2, '0');

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

async function open(query = '', options = {}) {
  const { context, page, goto, problems } = await openPage(browser, PAGE + query, { withCsp: true, width: 1280, height: 900, ...options });
  await answerApiInProcess(context, { email: null });
  await goto();
  await page.locator('.pm-card').first().waitFor({ state: 'attached' }); // attached, not visible: with a filter in the address the first block may be hidden
  return { context, page, problems };
}
const count = (page) => page.locator('#pm-count').innerText();
const unique = (page) => page.evaluate(() => new Set([...document.querySelectorAll('.pm-item:not([hidden])')].map((el) => el.dataset.slug)).size);

test('a block for every lecture in the order of the program, numbered in sequence; one opens its own view, and back leads to where the reader was', async () => {
  const { context, page, problems } = await open();
  assert.equal(await count(page), `Showing all ${map.problems.length} problems`);
  assert.equal(await page.locator('.pm-card:not(.pm-card--empty)').count() >= withProblems.length, true);
  const idx = await page.locator('.pm-card .pm-idx').allInnerTexts();
  assert.deepEqual(idx.slice(0, all.length), all.map((_, i) => two(i + 1)), 'numbered 01, 02, 03 ... with no gap, a lecture with no problems too');
  const titles = await page.locator('.pm-card .pm-ctitle').allInnerTexts();
  assert.deepEqual(titles.slice(0, all.length), all.map((l) => l.title), "the titles are the program's, in its order");
  assert.equal(await page.locator('.pm-card--empty').count(), all.filter((l) => !l.problems.length && !l.written).length, 'a lecture with no problems and no notes yet is a quiet block');
  assert.equal(await page.locator('.pm-card--ready').count(), all.filter((l) => l.written).length, 'a lecture whose notes are written says so');
  assert.equal(await page.locator('.pm-card svg use').count() >= all.length, true, 'every block has its icon');
  assert.equal(await page.locator('#lecture-5').isVisible(), false, "a lecture's own view is not shown with the blocks");

  // open a lecture that sets problems, scrolled down the page
  const target = withProblems[3];
  await page.locator(`.pm-card[data-lecture="${target.number}"]`).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await page.locator(`.pm-card[data-lecture="${target.number}"]`).click();
  const view = page.locator(`#lecture-${target.number}`);
  await view.waitFor({ state: 'visible' });
  assert.equal(new URL(page.url()).hash, `#lecture-${target.number}`);
  assert.equal(await page.locator('.pm-overview').isVisible(), false, 'the blocks give way to the lecture');
  assert.equal(await view.locator('h2').textContent(), target.title);
  assert.match(await view.locator('.pm-eyebrow').innerText(), new RegExp(`Lecture ${target.number} of ${all.length}`, 'i'));
  assert.match(await page.title(), new RegExp(target.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'the tab says which lecture');
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.tagName), 'H2', 'the heading has focus');
  assert.match(await view.locator('.pm-notes').innerText(), target.written ? /Ready/i : /Coming soon/i);
  assert.deepEqual(await view.locator('.pm-notes li').allInnerTexts(), target.cover, 'what the lecture will cover is what the program says');
  assert.deepEqual(await view.locator('.pm-title').allInnerTexts(), target.problems.map((e) => e.problem.title), 'its questions, in the order its days set them');
  assert.deepEqual(await view.locator('.pm-n').allInnerTexts(), target.problems.map((_, i) => String(i + 1)), 'numbered from 1');
  assert.equal(await view.locator('.pm-qcount').innerText(), String(target.problems.length));

  // the next lecture, then back to the blocks: the page is where it was and the block has focus
  await view.locator('a.pm-pager-next').click();
  await page.locator(`#lecture-${target.number + 1}`).waitFor({ state: 'visible' });
  await page.locator(`#lecture-${target.number + 1} .pm-back`).click();
  await page.locator('.pm-overview').waitFor({ state: 'visible' });
  await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 5, before, { timeout: 5000 });
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('pm-card')), true, 'back on the blocks, the block that was opened has focus');

  // a lecture with no problems has a view too
  const empty = all.find((l) => !l.problems.length && !l.written);
  await page.locator(`.pm-card[data-lecture="${empty.number}"]`).click();
  const quiet = page.locator(`#lecture-${empty.number}`);
  await quiet.waitFor({ state: 'visible' });
  assert.match(await quiet.innerText(), /does not set practice problems yet/);
  assert.deepEqual(problems.filter((p) => !/502|Failed to load resource/.test(p)), [], 'nothing is blocked by the real policy');

  // a lecture whose notes are written leads to them
  const ready = all.find((l) => l.written);
  if (ready) {
    await page.evaluate((n) => { location.hash = `#lecture-${n}`; }, ready.number);
    const readyView = page.locator(`#lecture-${ready.number}`);
    await readyView.waitFor({ state: 'visible' });
    const read = readyView.locator('a.pm-read');
    assert.equal(await read.textContent(), 'Read the notes');
    await read.click();
    await page.waitForURL((url) => url.pathname.startsWith('/sde-program/'));
    await page.locator('h1').first().waitFor({ state: 'visible' });
    assert.equal((await page.locator('h1').first().textContent()).trim(), ready.title, 'the link opens the lecture');
  }
  await context.close();
});

test('no working note of the people who fill the map in reaches the page', async () => {
  const { context, page } = await open();
  const text = await page.evaluate(() => document.querySelector('main').textContent);
  assert.doesNotMatch(text, /not visible|only the title is visible|Need more info/i);
  await context.close();
});

test('a filter leaves only the blocks and problems that match, says so inside a lecture, and lives in the address', async () => {
  const { context, page } = await open();
  await page.locator('select[data-filter="status"]').selectOption('exists');
  assert.equal(await count(page), `Showing ${onSite.length} of ${map.problems.length} problems`);
  assert.equal(await unique(page), onSite.length);
  const left = await page.locator('.pm-cell:not([hidden])').count();
  assert.ok(left > 0 && left < all.length, 'only the lectures with a match keep their block');
  assert.ok((await page.locator('.pm-track:not([hidden])').count()) < program.tracks.length, 'a track with no match is hidden');
  assert.match(await page.locator('.pm-cell:not([hidden]) .pm-cmeta').first().innerText(), /^\d+ of \d+ match$/, 'a block says how many of its problems match');
  assert.match(page.url(), /\?status=exists$/);

  // inside a lecture the filters still apply, and one click shows everything
  const lecture = all.find((l) => l.problems.some((e) => e.problem.status === 'exists') && l.problems.some((e) => e.problem.status !== 'exists'));
  await page.locator(`.pm-card[data-lecture="${lecture.number}"]`).click();
  const view = page.locator(`#lecture-${lecture.number}`);
  await view.waitFor({ state: 'visible' });
  const shown = await view.locator('.pm-item:not([hidden])').count();
  assert.equal(shown, lecture.problems.filter((e) => e.problem.status === 'exists').length, 'only the questions on the site');
  assert.match(await view.locator('.pm-filter-note').innerText(), new RegExp(`${shown} of this lecture's ${lecture.problems.length} questions match`));
  await view.locator('.pm-filter-note button').click();
  assert.equal(await view.locator('.pm-item:not([hidden])').count(), lecture.problems.length, 'Show all of them shows every question');
  assert.equal(new URL(page.url()).search, '', 'and the address holds no filter');
  await view.locator('.pm-back').click();
  await page.locator('.pm-overview').waitFor({ state: 'visible' });

  await page.locator('select[data-filter="topic"]').selectOption('arrays-and-hashing');
  await page.locator('select[data-filter="difficulty"]').selectOption('Medium');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.pm-item:not([hidden])')].map((el) => [el.dataset.topic, el.dataset.difficulty]));
  assert.ok(rows.every(([t, d]) => t === 'arrays-and-hashing' && d === 'Medium'), 'every row that is left matches every filter');

  await page.locator('#pm-search').fill('zzzzzzzz nothing');
  assert.equal(await page.locator('#pm-empty').isVisible(), true, 'and it says when nothing matches');
  await page.locator('.pm-clear').click();
  assert.equal(await count(page), `Showing all ${map.problems.length} problems`);
  assert.equal(new URL(page.url()).search, '', 'the address holds no filter when there is none');
  assert.equal(await page.locator('.pm-cell[hidden]').count(), 0, 'every block is back');

  await page.locator('#pm-search').fill('two sum');
  assert.ok((await unique(page)) >= 1, 'a search finds a problem by a word of its title');
  await context.close();
});

test('a problem on the site is a link to its page, one still to come is not, and a shared address applies its filters and opens its lecture', async () => {
  const first = onSite[0];
  const lecture = all.find((l) => l.problems.some((e) => e.problem.slug === first.slug));
  const { context, page } = await open(`?status=exists#lecture-${lecture.number}`);
  await page.locator(`#lecture-${lecture.number}`).waitFor({ state: 'visible' });
  const links = await page.locator('a.pm-title').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  assert.ok(links.length >= onSite.length, 'every problem on the site has a link (one that comes back has two)');
  assert.ok(links.every((href) => /^\/practice\/(code|quiz)\/[a-z0-9-]+\/$/.test(href)), 'a coding problem links to its code page, a quiz question to its quiz set');
  const link = page.locator(`#lecture-${lecture.number} .pm-item[data-slug="${first.slug}"] a.pm-title`).first();
  assert.equal(await link.getAttribute('href'), `/practice/code/${first.existing_slug}/`);
  await link.click();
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
  assert.equal(await deep.page.locator('#lecture-3').isVisible(), true, 'a link to a lecture shows its view');
  assert.equal(await deep.page.locator('.pm-overview').isVisible(), false);
  assert.equal(await deep.page.locator('#lecture-3 h2').textContent(), all[2].title);
  await deep.context.close();
});

test('on a phone nothing runs off the screen, and the Practice Center leads to the page', async () => {
  const phone = await open('', { width: 400, height: 800 });
  assert.equal(await phone.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'the blocks do not scroll the page sideways');
  await phone.page.locator(`.pm-card[data-lecture="${withProblems[1].number}"]`).click();
  await phone.page.locator(`#lecture-${withProblems[1].number}`).waitFor({ state: 'visible' });
  assert.equal(await phone.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'nor does a lecture');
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

test('each part of the program wears its own colour: a link for each part lands on its track, a track and its blocks share one colour, the parts differ, and dark changes them', async () => {
  const { context, page } = await open();
  const links = page.locator('.pm-jump-link');
  const parts = await links.count();
  assert.equal(parts, new Set(program.tracks.filter((t) => t.lectures.length).map((t) => t.group)).size, 'a link for each part of the program');
  const colours = await page.evaluate(() => [...document.querySelectorAll('.pm-jump-link')].map((a) => getComputedStyle(a).backgroundColor));
  assert.equal(new Set(colours).size, parts, 'every part has a colour of its own');
  assert.ok(colours.every((c) => c !== 'rgba(0, 0, 0, 0)'), 'and none is left unpainted');

  // the second link goes to the first track of its part, and that track, its numeral and its blocks wear the link's colour
  await links.nth(1).click();
  const trackId = (await links.nth(1).getAttribute('href')).slice(1);
  const seen = await page.evaluate((id) => {
    const track = document.getElementById(id);
    const card = track.querySelector('.pm-card');
    return { numeral: getComputedStyle(track.querySelector('.pm-trackno')).color, rule: getComputedStyle(track.querySelector('.pm-track-head')).borderBottomColor, tile: getComputedStyle(card.querySelector('.pm-tile')).borderTopColor, hue: track.dataset.hue };
  }, trackId);
  assert.equal(seen.numeral, colours[1], "the track's number is its link's colour");
  assert.equal(seen.rule, colours[1], 'so is the rule under its name');
  assert.equal(seen.tile, colours[1], 'and the icon of each block');
  assert.ok(seen.hue, 'the colour comes from the track, not from a rule that knows its name');

  // a lecture's view keeps the colour of its track
  const first = await page.evaluate((id) => document.getElementById(id).querySelector('.pm-card').dataset.lecture, trackId);
  await page.locator(`.pm-card[data-lecture="${first}"]`).click();
  await page.locator(`#lecture-${first}`).waitFor({ state: 'visible' });
  assert.equal(await page.evaluate((n) => getComputedStyle(document.querySelector(`#lecture-${n} .pm-dhead`)).borderBottomColor, first), colours[1], "a lecture's view keeps its track's colour");

  // in dark the colours are the lighter ones, and still differ
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await page.evaluate(() => [...document.querySelectorAll('.pm-jump-link')].map((a) => getComputedStyle(a).backgroundColor));
  assert.equal(new Set(dark).size, parts, 'in dark every part still has a colour of its own');
  assert.notDeepEqual(dark, colours, 'and they are not the light ones');
  await context.close();
});
