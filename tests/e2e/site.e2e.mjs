// Browser checks for the parts of the site that have to keep working: a lesson opens with its heading, its text and a
// real link for every module; videos (one written into a module's text, and a module's own from content/videos.json,
// with its chapters) play under the real Content-Security-Policy and the Videos screen lists them; the landing page's
// animation is off for people who ask for less motion; and the built pages carry what search engines read.
//
// Needs a built site being served and a browser:
//
//   npm run build && npm run preview          (serves dist/ on http://localhost:4180)
//   npm run test:e2e
//
// BASE points it elsewhere (a deployed preview); E2E_EXECUTABLE names a Chromium binary, otherwise the installed
// browser channel from site.config.json (screenshots.browserChannel) is used.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, CONTENT_ROOT, config, isPlaceholderText } from '../../scripts/lib/config.mjs';
import { parseClock } from '../../webapp/src/lib/curriculum/videos.js';
import { DIAGRAMS } from '../../webapp/src/config/diagrams.js';
import { HERO } from '../../webapp/src/config/landing.js';
import { watchPath } from '../../webapp/src/lib/curriculum/watch.js';
import { BASE, launchBrowser, openPage, openFixtureLesson, lessonWith, publicVideos, aVideoLesson } from './support.mjs';
import { FIGURE_WITH_LONG_NAME, FIGURES_WITH_SHORT_NAMES, NOTES_WITH_LINE_BREAKS, READABILITY_LESSON } from './fixtures/diagrams.mjs';

const LESSON = '/backend/03-authentication-and-authorization/01-sessions-and-cookies/';
const NEXT_LESSON = '/backend/03-authentication-and-authorization/02-jwt-deep-dive/';
const VIDEO_ID = 'jNQXAC9IVRw';
// A module with a public video of its own in content/videos.json (found there, so a video going public or private does not break the tests),
// a written lecture, and a lecture whose text is still to come.
const VIDEO_LESSON_VIDEO = aVideoLesson();
const { url: VIDEO_LESSON, id: VIDEO_LESSON_ID, lesson: VIDEO_LESSON_NOTES } = VIDEO_LESSON_VIDEO;
const LECTURE = '/system-design/01-core-fundamentals/01-what-is-system-design/';

// A lecture whose video is published but whose text is not written yet: found in the content, so writing the last of them does not
// break the tests. When there is none left, the checks about such a lecture are skipped (the unit tests keep the rule itself).
function findSoonLecture() {
  const { videos } = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'videos.json'), 'utf8'));
  for (const video of videos) {
    if (!video.file) continue; // a video with no module yet (docs/VIDEOS.md allows it) has no lecture text to be missing
    const file = path.join(CONTENT_ROOT, video.file);
    if (video.chapters?.length >= 3 && fs.existsSync(file) && isPlaceholderText(fs.readFileSync(file, 'utf8'))) {
      return { url: `/${video.file.replace(/README\.md$/, '')}`, summary: video.summary };
    }
  }
  return null;
}
const SOON = findSoonLecture();
const SOON_LECTURE = SOON?.url;
const NO_SOON = { skip: SOON ? false : 'every lecture with a video has its text now' };

// Same dynamic lookup for an unwritten module that has no video yet: when every module is written, skip the E2E check
// (unit tests keep the noindex/omission rule itself).
function findUnwrittenNoVideo() {
  const { tree } = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'docs-index.json'), 'utf8'));
  const { videos } = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'videos.json'), 'utf8'));
  const withVideo = new Set(videos.map((v) => v.file));
  let found = null;
  (function walk(nodes) {
    for (const node of nodes || []) {
      if (found) return;
      if (node.file && node.planned && !withVideo.has(node.file)) {
        found = `/${node.file.replace(/README\.md$/, '')}`;
        return;
      }
      walk(node.children);
    }
  })(tree);
  return found;
}
const UNWRITTEN_NO_VIDEO = findUnwrittenNoVideo();
const NO_UNWRITTEN = { skip: UNWRITTEN_NO_VIDEO ? false : 'all modules are written now' };

let browser;
before(async () => { browser = await launchBrowser(); });
after(async () => { await browser.close(); });

const open = (url, options) => openPage(browser, url, options);

// The tests of how a lesson draws escape sequences, its reading measure and its opening time line need a lesson that writes escape sequences in a sentence,
// in a bare code block, in a diagram's labels and in a heading, with a callout, a time line, a table and a diagram. They used HTTP Protocol Basics itself,
// and each rewrite of that lesson broke them, so they show a frozen copy of it (tests/e2e/fixtures/http-wire-lesson.md), as the diagram tests do.
const WIRE_LESSON = fs.readFileSync(new URL('./fixtures/http-wire-lesson.md', import.meta.url), 'utf8');
const openWire = (options) => openFixtureLesson(browser, WIRE_LESSON, options);

// The built pages are read straight off disk (dist/), the way a crawler gets them, with no browser involved.
const builtPage = (url) => fs.readFileSync(path.join(ROOT, 'dist', ...url.split('/').filter(Boolean), 'index.html'), 'utf8');
// The title the build wrote into a page, as text. A lesson's title is its own heading, which its author changes, so a test compares the live page with
// the built one instead of naming a title; what it asserts about the title itself is the rule (topic first, no "Module 01:").
const unescapeHtml = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const builtTitle = (url) => unescapeHtml(/<title>([^<]*)<\/title>/.exec(builtPage(url))[1]);
const ldOf = (html) => JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
// A PNG's size, read from its header (the 8-byte signature, then the IHDR chunk: width and height as 32-bit numbers).
function pngSize(file) {
  const png = fs.readFileSync(file);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${file} is a PNG`);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

test('a lesson opens with a topic-first title, its heading, its text and real links in the sidebar', async () => {
  const { context, page, problems, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content p');
  assert.equal(await page.title(), builtTitle(LESSON), 'the live page says what the built page says');
  assert.doesNotMatch(await page.title(), /^(Module|Lesson) \d+/, 'topic first, not the number');
  assert.match(await page.textContent('h1.doc-title'), /Sessions and Cookies/);
  // Only the open tracks draw their rows (a closed one is none of the page's elements), and every row that is drawn is a real link.
  const rows = await page.locator('#sidebar .row[data-file]').count();
  assert.ok(rows >= 5 && rows < 300, `${rows} rows are drawn, not the whole curriculum`);
  assert.equal(await page.locator('#sidebar .row[data-file] a.name[href]').count(), rows, 'every module row is a link');
  assert.equal(await page.locator('.content-skeleton').count(), 0, 'the skeleton is gone once the text is there');
  assert.ok(await page.locator('#pager').count() === 1);
  // nothing makes the reading column scroll sideways
  assert.ok(await page.evaluate(() => document.querySelector('#main').scrollWidth <= document.querySelector('#main').clientWidth + 1));
  assert.deepEqual(problems.filter((p) => !/Content Security Policy|cloudflareinsights/.test(p) && !/\/api\//.test(p) && !/Failed to load resource/.test(p)), []);
  await context.close();
});

test('the Python data track starts at 00 and follows progress in the sidebar', async () => {
  const { context, page, goto } = await open('/ml/00-python-data-stack-and-eda/', { width: 1440 });
  try {
    await goto();
    const rows = page.locator('#modules + ol a[data-path]');
    const next = page.locator('#modules + ol a[data-next]');
    await next.waitFor();
    const numbers = await rows.locator('.track-number').allTextContents();
    assert.ok(numbers.length > 1);
    const paths = await rows.evaluateAll((links) => links.map((link) => link.getAttribute('data-path')));
    assert.deepEqual(numbers, paths.map((file) => file.split('/').at(-2).slice(0, 2)), 'shown module numbers match their published addresses');
    assert.equal(numbers[0], '00');
    assert.equal(await page.locator('.finish').count(), 0);
    const first = await next.getAttribute('data-path');
    const current = page.locator(`#modules + ol a[data-path="${first}"]`);
    const check = page.locator(`#sidebar .row[data-file="${first}"] button.check`);
    await check.click();
    await current.getByText('In progress').waitFor();
    await check.click();
    await current.getByText('Completed').waitFor();
    assert.notEqual(await next.getAttribute('data-path'), first, 'the next unfinished module is offered');
    const nextNumber = await next.locator('.track-number').innerText();
    const target = await next.evaluate((a) => a.href);
    await page.setViewportSize({ width: 320, height: 780 });
    assert.ok(await page.locator('#main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await page.getByRole('button', { name: `Continue module ${nextNumber}` }).click();
    await page.waitForURL(target);
  } finally {
    await context.close();
  }
});

test('Python lessons keep full titles, section links and phone diagrams usable', async () => {
  const { context, page, goto } = await open('/ml/00-python-data-stack-and-eda/00-jupyter-uv-and-reproducible-data-environments/', { width: 1440, motion: 'reduce' });
  try {
    await goto();
    const row = page.locator('#tree .row.sel');
    assert.equal(await row.locator('.ord').innerText(), '00');
    assert.ok((await row.getAttribute('title')).includes(await page.locator('h1.doc-title').innerText()));
    assert.ok(await page.locator('#tree .data-row .ttl').evaluateAll((names) =>
      names.length > 0 && names.every((n) => n.scrollHeight <= n.clientHeight + 1)));
    assert.equal(await page.locator('.lesson-facts dt').count(), 3);
    await page.locator('.lesson-more summary').click();
    await page.locator('#tagRow .tag').first().waitFor();
    await page.getByRole('button', { name: 'Show all subsections' }).click();
    assert.equal(await page.locator('#toc .lv3').count(), await page.locator('#content h3').count());
    await page.locator('.lesson-jumps').getByText('Quiz').click();
    assert.equal(new URL(page.url()).hash, '#checkpoint-quiz');
    await page.waitForFunction(() => Math.abs(document.getElementById('checkpoint-quiz').getBoundingClientRect().top) < 160);
    await page.setViewportSize({ width: 320, height: 780 });
    const frames = page.locator('.diagram-scroll');
    await frames.first().locator('svg').waitFor();
    assert.ok(await frames.evaluateAll((items) => items.every((el) => el.scrollWidth <= el.clientWidth + 1)));
    assert.ok(await page.locator('#main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  } finally {
    await context.close();
  }
});

test('a line along the top fills as a lesson is read, and is empty at its start', async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content p');
  const filled = () => page.locator('.read-progress i').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  assert.equal(await page.locator('.read-progress').count(), 1, 'one line, not two');
  assert.equal(await filled(), 0);
  await page.evaluate(() => { const m = document.querySelector('#main'); m.scrollTop = (m.scrollHeight - m.clientHeight) / 2; });
  await page.waitForFunction(() => Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('.read-progress i')).transform).a - 0.5) < 0.05);
  await page.evaluate(() => { const m = document.querySelector('#main'); m.scrollTop = m.scrollHeight; });
  await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.read-progress i')).transform).a > 0.98);
  assert.equal(await page.locator('.read-progress').getAttribute('aria-hidden'), 'true', 'it says nothing a scrollbar does not');
  await context.close();
});

test('code is highlighted after the text, from its own chunk', async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content .codeblock code.hljs', { timeout: 10000 });
  await context.close();
});

test("code is coloured like VS Code's Dark+ and Light+, and the colours follow the reader's choice of theme and, when there is none, the system", async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  const keyword = page.locator('#content .codeblock .hljs-keyword').first();
  await keyword.waitFor({ timeout: 10000 });
  const colour = () => keyword.evaluate((el) => getComputedStyle(el).color);
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'auto'));
  await page.emulateMedia({ colorScheme: 'light' });
  assert.equal(await colour(), 'rgb(175, 0, 219)', 'Light+ purple for a keyword when the system is light');
  await page.emulateMedia({ colorScheme: 'dark' });
  assert.equal(await colour(), 'rgb(197, 134, 192)', 'Dark+ pink for a keyword when the system is dark');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  assert.equal(await colour(), 'rgb(175, 0, 219)', 'a reader who chose light gets light even on a dark system');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.emulateMedia({ colorScheme: 'light' });
  assert.equal(await colour(), 'rgb(197, 134, 192)', 'and one who chose dark gets dark on a light system');
  const kinds = await page.evaluate(() => {
    const colours = new Set();
    for (const el of document.querySelectorAll('#content .codeblock code.hljs span')) colours.add(getComputedStyle(el).color);
    return colours.size;
  });
  assert.ok(kinds >= 4, `a block of code has several colours, not one (it has ${kinds})`);
  await context.close();
});

test('the end of a lecture is two cards and a track bar, real links to the lectures either side, in place of the plain line', async () => {
  const { context, page, goto } = await open('/sde-program/03-problem-solving-foundations-2/03-introduction-to-hashing/');
  await goto();
  const nav = page.locator('#content .lec-next');
  await nav.waitFor({ timeout: 10000 });
  assert.equal(await nav.locator('.lec-next__card').count(), 2, 'the previous lecture and the next');
  assert.equal(await nav.locator('.lec-next__card--prev .lec-next__title').innerText(), 'Problem Solving Session');
  assert.equal(await nav.locator('.lec-next__card--next .lec-next__title').innerText(), 'More Problems on Hashing');
  assert.match(await nav.locator('.lec-next__card--prev').getAttribute('href'), /\/03-problem-solving-foundations-2\/02-problem-solving-session\/$/);
  assert.match(await nav.locator('.lec-next__card--next').getAttribute('href'), /\/03-problem-solving-foundations-2\/04-more-problems-on-hashing\/$/);
  assert.match(await nav.locator('.lec-next__track').getAttribute('href'), /\/sde-program\/03-problem-solving-foundations-2\/$/);
  assert.doesNotMatch(await page.locator('#content').innerText(), /Previous: [^\n]* · Next:/, 'the plain line is gone');
  await nav.locator('.lec-next__card--prev').click();
  await page.waitForURL(/\/02-problem-solving-session\/$/);
  await context.close();
});

test('every page says where to go next in one way: a lesson that ends with a sentence gets the same cards, completed with its previous lesson, and the pager is not drawn twice', async () => {
  const { context, page, goto } = await open('/system-design/01-core-fundamentals/07-horizontal-scaling/');
  await goto();
  const nav = page.locator('#content .lec-next');
  await nav.waitFor({ timeout: 10000 });
  assert.equal(await nav.locator('.lec-next__card').count(), 2, 'the author named only the next lesson; the curriculum adds the previous one');
  assert.match(await nav.locator('.lec-next__card--next .lec-next__title').innerText(), /Latency/);
  assert.match(await nav.locator('.lec-next__card--next .lec-next__note').innerText(), /break latency down/i, 'what the author said about the next lesson is on its card');
  assert.match(await nav.locator('.lec-next__card--prev').getAttribute('href'), /\/system-design\/01-core-fundamentals\/06-/, 'the previous lesson, from the order of the curriculum');
  assert.equal(await page.locator('#pager').isVisible(), false, 'the pager is not drawn under cards that say the same');
  assert.doesNotMatch(await page.locator('#content').innerText(), /Continue with Lesson 08/, 'the plain sentence is gone from the page');
  await nav.locator('.lec-next__card--next').click();
  await page.waitForURL(/\/08-/);
  await context.close();
});

/** The first lecture of the SDE Program that is not written yet, comes right after a written lecture (the last one of the track before it, when it is the first of its track) and is followed by one that is not written either, or by nothing (it is found, so writing the next lecture does not break the test): its pager has a previous card and no next one. */
function firstUnwrittenLecture() {
  const program = path.join(CONTENT_ROOT, 'sde-program');
  // every lecture of the program in order, track after track
  const all = fs.readdirSync(program).filter((f) => /^\d\d-/.test(f)).sort().flatMap((trackName) => {
    const track = path.join(program, trackName);
    return fs.readdirSync(track).filter((f) => fs.existsSync(path.join(track, f, 'README.md'))).sort().map((folder) => {
      const text = fs.readFileSync(path.join(track, folder, 'README.md'), 'utf8');
      return { url: `/sde-program/${trackName}/${folder}/`, soon: /\*\*Coming soon\.\*\*/.test(text), title: (text.match(/^# (.+)$/m) || [])[1] };
    });
  });
  for (const [k, lecture] of all.entries()) {
    if (k === 0 || !lecture.soon || all[k - 1].soon) continue;
    const next = all[k + 1];
    if (next && !next.soon) continue;
    return { url: lecture.url, after: next ? next.url : null, previous: all[k - 1].title };
  }
  throw new Error('every lecture of the SDE Program is written: this test needs one that is not');
}

test('a page whose text has no ending of its own gets the pager, drawn with the same cards', async () => {
  const soon = firstUnwrittenLecture();
  const { context, page, goto } = await open(soon.url);
  await goto();
  const pager = page.locator('#pager');
  await pager.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(await pager.getAttribute('class'), /\blec-next\b/, 'the same block as everywhere');
  // the lecture after it is not written either, and the pager only offers lessons that are: there is a previous card, and a next card (a written lesson from further on in the library, once one exists) is never the unwritten lecture
  assert.equal(await pager.locator('a.lec-next__card--prev').count(), 1, 'the previous lesson');
  assert.equal((await pager.locator('a.lec-next__card--prev .lec-next__title').innerText()).trim(), soon.previous);
  for (const href of await pager.locator('a.lec-next__card--next').evaluateAll((links) => links.map((a) => a.getAttribute('href')))) {
    assert.notEqual(href, soon.after, 'the next card never leads to a lecture that is not written');
  }
  // and a written lesson's pager (this one is hidden under the cards of its own text) draws a next card in its colour: the same stylesheet as the cards of the text
  const strong = await page.evaluate(() => {
    const nav = document.createElement('nav');
    nav.className = 'lec-next';
    nav.id = 'pager';
    nav.innerHTML = '<a class="lec-next__card lec-next__card--next" href="#"><span class="lec-next__title">x</span></a>';
    document.body.append(nav);
    const s = getComputedStyle(nav.querySelector('a'));
    const out = { shadow: s.boxShadow, align: s.textAlign };
    nav.remove();
    return out;
  });
  assert.notEqual(strong.shadow, 'none', 'the next card is the stronger one: its colour is drawn round it');
  assert.equal(strong.align, 'right');
  await context.close();
});

test('a numbered list inside an answer box has room for its numbers, so the box does not cut them off ("1." read as "l.")', async () => {
  const { context, page, goto } = await open('/sde-program/03-problem-solving-foundations-2/03-introduction-to-hashing/');
  await goto();
  const key = page.locator('#content details', { hasText: 'Show Answer Key' }).first();
  await key.waitFor({ timeout: 10000 });
  await key.evaluate((el) => { el.open = true; });
  const room = await key.evaluate((el) => {
    const item = el.querySelector(':scope > ol > li');
    return item.getBoundingClientRect().left - el.getBoundingClientRect().left;
  });
  assert.ok(room >= 34, `the numbers hang left of the text and need about 24px inside the box; there are ${Math.round(room)}px (the box padding alone is 15)`);
  await context.close();
});

test('an escape sequence in a sentence is a quiet token, not a grey box, and its text is what the author wrote', async () => {
  const { context, page, goto } = await openWire();
  await goto();
  await page.waitForSelector('#content .cblock-tip');
  const tokens = page.locator('#content :not(pre) > code.code-control');
  assert.ok(await tokens.count() >= 3, 'the lesson writes CRLF, the empty line and a bare newline as code');
  for (const text of await tokens.allTextContents()) assert.match(text, /^(?:\\[rnt0])+$/, 'only escape sequences, with the backslashes still there');
  const look = (el) => { const s = getComputedStyle(el); return { border: s.borderTopWidth, color: s.color, background: s.backgroundColor }; };
  const token = await tokens.first().evaluate(look);
  const name = await page.locator('#content :not(pre) > code:not(.code-control)').first().evaluate(look);
  assert.equal(token.border, '0px', 'no box around it, so "(\\r\\n)" does not read as a bracket, a gap and a button');
  assert.notEqual(token.background, 'rgba(0, 0, 0, 0)', 'a tint, so it is still seen as code');
  assert.notEqual(token.color, name.color, 'drawn apart from a name such as Content-Length');
  assert.equal(name.border, '1px', 'and that name keeps the pill it always had');
  await context.close();
});

test('the same token marks an escape sequence in a plain code block, a diagram label and the page outline, and the text under it is unchanged', async () => {
  const { context, page, goto } = await openWire({ width: 1800, height: 900 });
  await goto();
  await page.waitForSelector('#content .mermaid-diagram svg');
  const escapes = /^(?:\\[rnt0])+$/;
  const fill = (el) => getComputedStyle(el).fill;
  const color = (el) => getComputedStyle(el).color;

  // The wire-format sketch is a bare fence, so nothing highlights it: without the token its "\r\n" notes are as grey as the box around them.
  const sketch = page.locator('#content .codeblock pre', { hasText: 'Mandatory!' }).first();
  const marks = sketch.locator('.code-control');
  assert.ok(await marks.count() >= 4, 'the sketch marks every line ending it shows');
  for (const text of await marks.allTextContents()) assert.match(text, escapes, 'only escape sequences, with the backslashes still there');
  assert.ok((await sketch.textContent()).includes(String.raw`│ \r\n (Mandatory!)`), 'the line reads as the author wrote it');
  assert.notEqual(await marks.first().evaluate(color), await sketch.locator('code').evaluate(color), 'and the mark is drawn apart from the box');

  // A sequence diagram labels its arrows with the bytes on the wire.
  const labelled = page.locator('#content .mermaid-diagram .code-control');
  assert.ok(await labelled.count() >= 4, 'the diagram marks the line endings in its labels');
  for (const text of await labelled.allTextContents()) assert.match(text, escapes);
  assert.notEqual(await labelled.first().evaluate(fill), await labelled.first().evaluate((el) => getComputedStyle(el.closest('text') || el.parentElement).fill), 'drawn apart from the rest of the label');

  // The outline lists headings as plain text, so it cuts them up itself.
  const outline = page.locator('#toc a', { hasText: 'Lab 2' });
  assert.equal(await outline.locator('.code-control').count(), 1);
  assert.match(await outline.textContent(), /Socket Hang \(Missing \\r\\n\\r\\n\)$/, 'the heading reads in full');
  await context.close();
});

test('on a wide screen a lesson\'s prose, callouts and rules end at one edge, and code and tables keep the whole column, and diagrams at least that', async () => {
  const { context, page, goto } = await openWire({ width: 1800, height: 900 });
  await goto();
  await page.waitForSelector('#content .cblock-tip');
  await page.waitForSelector('#content .mermaid-diagram svg'); // the diagram is drawn after the text, by code fetched with mermaid: measure it once it is there
  const widths = await page.evaluate(() => {
    const width = (selector) => Math.round(document.querySelector(selector).getBoundingClientRect().width);
    return {
      paragraph: width('#content > p'), callout: width('#content > .cblock-tip'), list: width('#content > ul'), quote: width('#content > blockquote'), rule: width('#content > hr'),
      heading: width('#content > h2'), code: width('#content > .codeblock'), table: width('#content table'), diagram: width('#content .mermaid-diagram'), column: width('#content'),
      sideways: document.documentElement.scrollWidth - innerWidth
    };
  });
  assert.ok(widths.paragraph < widths.column, 'the column is wider than a line of text, or there is nothing to line up');
  for (const name of ['callout', 'list', 'quote', 'rule', 'heading']) assert.ok(Math.abs(widths[name] - widths.paragraph) <= 1, `${name} is ${widths[name]}px, the paragraph ${widths.paragraph}px`);
  for (const name of ['code', 'table']) assert.equal(widths[name], widths.column, `${name} keeps the whole column`);
  // A diagram keeps at least the column and, on a screen with room to spare, takes more of it (test/e2e/diagram-stepper.e2e.mjs measures how much).
  assert.ok(widths.diagram >= widths.column, `the diagram is ${widths.diagram}px, the column ${widths.column}px`);
  assert.ok(widths.sideways <= 0, 'and nothing makes the page scroll sideways');
  await context.close();
});

// The transformer lesson's diagrams are the ones that showed the fault: a ten-participant sequence diagram shrunk until its smallest text was
// 3px, two regions written near-black (their messages invisible in the light theme), and nodes filled dark red and dark green under dark ink.
// That lesson's diagrams were later split into smaller ones, so the test shows its own copy of them (fixtures/diagrams.mjs READABILITY_LESSON).
test('a diagram keeps its text readable, scrolls inside its own frame when it is wide, reads in both themes, and opens full screen', async () => {
  const { context, page, goto } = await openFixtureLesson(browser, READABILITY_LESSON, { width: 1280, height: 900 });
  await goto();
  await page.waitForSelector('#content .mermaid-diagram svg');
  await page.waitForFunction(() => !document.querySelector('#content code.language-mermaid') && !document.querySelector('#content .mermaid-diagram[style*="hidden"]'));

  // What a reader sees, measured in the page: the smallest text of each diagram, whether its frame scrolls, and the contrast of the text drawn
  // over a highlighted region and of every label drawn on a fill its author chose.
  const inspect = () => page.evaluate(() => {
    const rgb = (s) => { const m = String(s).match(/[\d.]+/g); return { r: +m[0], g: +m[1], b: +m[2] }; };
    const lum = ({ r, g, b }) => [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    return [...document.querySelectorAll('#content .mermaid-diagram')].map((wrap) => {
      const svg = wrap.querySelector('svg');
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      const sizes = [...svg.querySelectorAll('text, foreignObject span, foreignObject p')].filter((t) => t.textContent.trim()).map((t) => parseFloat(getComputedStyle(t).fontSize));
      const message = svg.querySelector('.messageText');
      const regions = [...svg.querySelectorAll('rect.rect')].map((rect) => ratio(rgb(rect.getAttribute('fill').startsWith('hsl') ? getComputedStyle(rect).fill : rect.getAttribute('fill')), rgb(getComputedStyle(message).fill)));
      const labels = [];
      for (const group of svg.querySelectorAll('g.node')) {
        const shape = group.querySelector('rect, polygon, path');
        for (const label of group.querySelectorAll('.nodeLabel')) labels.push(ratio(rgb(getComputedStyle(shape).fill), rgb(getComputedStyle(label).color)));
      }
      return { seen: Math.min(...sizes) * scale, wide: wrap.classList.contains('is-wide'), regions, labels };
    });
  });

  for (const theme of ['light', 'dark']) {
    const before = await page.evaluate(() => document.querySelector('#content .mermaid-diagram rect.rect').getAttribute('fill'));
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    if (theme === 'dark') await page.waitForFunction((was) => document.querySelector('#content .mermaid-diagram rect.rect').getAttribute('fill') !== was, before);
    await page.waitForTimeout(300);
    const diagrams = await inspect();
    assert.equal(diagrams.length, 3, 'the lesson draws its three diagrams');
    for (const [i, d] of diagrams.entries()) {
      assert.ok(d.seen >= DIAGRAMS.minTextPx - 0.5, `${theme}: diagram ${i + 1}'s smallest text is ${d.seen.toFixed(1)}px on screen, at least ${DIAGRAMS.minTextPx}px is the rule`);
      for (const r of d.regions) assert.ok(r >= DIAGRAMS.minContrast, `${theme}: a message over a highlighted region has ${r.toFixed(2)}:1 contrast`);
      for (const r of d.labels) assert.ok(r >= DIAGRAMS.minContrast, `${theme}: a node label has ${r.toFixed(2)}:1 contrast against its fill`);
    }
    assert.equal(diagrams[0].regions.length, 2, 'the first diagram keeps its two highlighted regions');
    assert.ok(diagrams[0].wide, 'the ten-participant diagram is wider than the column at a readable size, so its frame scrolls');
    assert.ok(diagrams[1].labels.length >= 10, 'the labels of the second diagram were all measured');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'and the page itself does not scroll sideways');
  }

  // Full screen: the drawing moves into a dialog, zooms, and comes back to its frame when the dialog closes, with focus where it was.
  const frame = page.locator('#content .mermaid-diagram').first();
  const opener = frame.locator('.diagram-tools__open');
  assert.equal(await opener.getAttribute('aria-label'), DIAGRAMS.labels.openHint);
  await opener.click();
  const viewer = page.locator('dialog.diagram-viewer');
  await viewer.locator('svg[aria-roledescription="sequence"]').waitFor();
  assert.ok(await viewer.evaluate((d) => d.open), 'the dialog is open');
  assert.match(await viewer.locator('.diagram-viewer__title').textContent(), /^Diagram: 1\. Visual Mental Models/, 'and named after the heading the diagram sits under');
  assert.equal(await frame.locator('.diagram-scroll svg').count(), 0, 'the drawing was moved, not copied');
  const zoom = () => viewer.locator('.diagram-viewer__zoom').textContent();
  const opened = await zoom();
  await page.keyboard.press('+');
  assert.notEqual(await zoom(), opened, 'the + key zooms');
  await viewer.getByRole('button', { name: DIAGRAMS.labels.fitHint }).click();
  assert.ok(parseInt(await zoom(), 10) < parseInt(opened, 10), 'Fit shows the whole diagram, smaller than its readable size');
  await page.keyboard.press('Escape');
  assert.ok(!(await viewer.evaluate((d) => d.open)), 'Escape closes it');
  assert.equal(await frame.locator('.diagram-scroll svg').count(), 1, 'the drawing is back in its frame');
  assert.ok(await opener.evaluate((b) => b === document.activeElement), 'and focus is back on the button that opened it');
  await context.close();
});

// A stick figure's name is drawn under the figure and mermaid reserves no room for it, so a name that wraps ran into the note below it and the copy of the
// figure at the bottom was cut off by the drawing's edge. The Google Web Accelerator lesson showed it; 112 figures in 93 lessons have names that long.
// The diagrams are the test's own (fixtures/diagrams.mjs): it used three lessons', and broke when their diagrams were compacted.
test('a stick figure whose name wraps is drawn as a box, so no name runs into what is below it or is cut off, and a short name keeps its figure', async () => {
  const measure = (page) => page.evaluate((slack) => [...document.querySelectorAll('#content .mermaid-diagram svg[aria-roledescription="sequence"]')].map((svg) => {
    const box = svg.viewBox.baseVal;
    const outside = [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim()).filter((t) => {
      const b = t.getBBox();
      return b.y < box.y - slack || b.y + b.height > box.y + box.height + slack || b.x < box.x - slack || b.x + b.width > box.x + box.width + slack;
    }).map((t) => t.textContent.trim());
    return {
      figures: [...svg.querySelectorAll('g.actor-man.actor-top')].map((g) => ({ name: g.getAttribute('name'), lines: g.querySelectorAll('text').length })),
      boxes: [...svg.querySelectorAll('rect.actor-top')].length,
      text: svg.textContent,
      outside
    };
  }), DIAGRAMS.labelSlackPx);

  const long = await openFixtureLesson(browser, lessonWith(FIGURE_WITH_LONG_NAME), { width: 1280, height: 900 });
  await long.goto();
  await long.page.waitForFunction(() => document.querySelector('#content .mermaid-diagram svg[aria-roledescription="sequence"]') && !document.querySelector('#content .mermaid-diagram[style*="hidden"]'));
  const crawler = (await measure(long.page))[0];
  assert.deepEqual(crawler.figures, [], 'the crawler, whose name is three lines, is no longer a figure');
  assert.equal(crawler.boxes, 4, 'it is a box like the other three participants');
  assert.match(crawler.text.replace(/\s+/g, ''), /GoogleWebAccelerator\/BrowserPrefetcher/, 'with its whole name (the drawing joins wrapped lines without a space)');
  assert.deepEqual(crawler.outside, [], 'and nothing the diagram says is outside its drawing');
  await long.context.close();

  const short = await openFixtureLesson(browser, lessonWith(FIGURES_WITH_SHORT_NAMES), { width: 1280, height: 900 });
  await short.goto();
  await short.page.waitForFunction(() => document.querySelector('#content .mermaid-diagram svg[aria-roledescription="sequence"]') && !document.querySelector('#content .mermaid-diagram[style*="hidden"]'));
  const routing = (await measure(short.page))[0];
  assert.ok(routing.figures.length >= 1, 'a name that fits on one line keeps its stick figure');
  for (const figure of routing.figures) assert.equal(figure.lines, 1, `${figure.name} is one line`);
  assert.deepEqual(routing.outside, [], 'and nothing is outside its drawing');
  await short.context.close();

  // A note whose text holds a line break is not wrapped by mermaid and was only as wide as its actor, so its lines ran out of the box and, over the
  // leftmost actor, out of the drawing ("Served INSTANTLY from local disk" lost its first letters). Every note now holds its own lines.
  const caching = await openFixtureLesson(browser, lessonWith(NOTES_WITH_LINE_BREAKS), { width: 1280, height: 900 });
  await caching.goto();
  await caching.page.waitForFunction(() => document.querySelector('#content .mermaid-diagram svg[aria-roledescription="sequence"]') && !document.querySelector('#content .mermaid-diagram[style*="hidden"]'));
  const notes = await caching.page.evaluate((slack) => [...document.querySelectorAll('#content .mermaid-diagram svg[aria-roledescription="sequence"]')].flatMap((svg) => [...svg.querySelectorAll('rect.note')].map((rect) => {
    const x = Number(rect.getAttribute('x')), width = Number(rect.getAttribute('width'));
    const lines = [...rect.parentNode.querySelectorAll('text')].map((t) => t.getBBox());
    return { spill: Math.max(0, ...lines.map((b) => Math.max(x - b.x, b.x + b.width - (x + width)))), slack, text: rect.parentNode.textContent.slice(0, 30) };
  })), DIAGRAMS.labelSlackPx);
  assert.ok(notes.length >= 8, 'the lesson’s notes were measured');
  for (const note of notes) assert.ok(note.spill <= note.slack, `the note "${note.text}" holds its lines (they spill ${note.spill.toFixed(1)}px)`);
  assert.deepEqual((await measure(caching.page)).flatMap((d) => d.outside), [], 'and nothing is outside the drawings, the one that was cut off included');
  await caching.context.close();
});

test('the line that opens a lesson with a time does not call it reading time under a header that gives the reading time', async () => {
  const { context, page, goto } = await openWire();
  await goto();
  await page.waitForSelector('#content blockquote');
  assert.match(await page.textContent('#content blockquote'), /Estimated Time to Complete:\s*\d+ minutes/);
  assert.doesNotMatch(await page.textContent('#content'), /Estimated Reading Time/);
  assert.match(await page.textContent('#article'), /\d+ min read/, 'the header still says how long it takes to read');
  await context.close();
});

test('the heading is on screen before the text arrives, and nothing moves when it does', async () => {
  const { context, page } = await open(LESSON);
  // The text is held back until the checks below have been made, not for a fixed time: on a busy machine the page can take longer than
  // any fixed delay to get as far as the heading, and the test then looked at a page whose text had already arrived.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await context.route('**/README.md', async (route) => { await held; await route.continue(); });
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  const loading = page.goto(BASE + LESSON, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1.doc-title');
  assert.equal(await page.locator('.content-skeleton').count(), 1, 'a skeleton holds the place of the text');
  assert.equal(await page.locator('#pager').count(), 0, 'the previous/next cards wait for the text');
  release();
  await loading;
  await page.waitForSelector('#content p');
  await page.waitForTimeout(800);
  assert.ok(await page.evaluate(() => window.__cls) < 0.05, 'layout shift stays well under the "good" limit of 0.1');
  await context.close();
});

test('a sidebar link opens the module in place; a click meant for a new tab is left to the browser', async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content p');
  await page.evaluate(() => { window.__stillHere = true; document.addEventListener('click', (e) => { window.__defaultPrevented = e.defaultPrevented; }); });
  const link = page.locator(`#sidebar a.name[href="${NEXT_LESSON}"]`);
  await link.scrollIntoViewIfNeeded();
  await link.click({ modifiers: ['Control'] });
  assert.equal(await page.evaluate(() => window.__defaultPrevented), false, 'ctrl+click is not intercepted');
  for (const extra of context.pages()) if (extra !== page) await extra.close();
  await link.click();
  await page.waitForURL('**' + NEXT_LESSON);
  await page.waitForSelector('h1.doc-title');
  assert.equal(await page.evaluate(() => window.__stillHere), true, 'the page was not reloaded');
  assert.equal(await page.title(), builtTitle(NEXT_LESSON));
  await context.close();
});

test("the browser's Back and Forward buttons walk the pages you have read, and the page you are on adds nothing", async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content p');
  await page.evaluate(() => { window.__stillHere = true; });
  await page.locator(`#sidebar a.name[href="${NEXT_LESSON}"]`).click();
  await page.waitForURL('**' + NEXT_LESSON);
  await page.waitForFunction((title) => document.title === title, builtTitle(NEXT_LESSON));

  await page.goBack();
  await page.waitForURL('**' + LESSON);
  await page.waitForFunction((title) => document.title === title, builtTitle(LESSON));
  assert.match(await page.textContent('h1.doc-title'), /Sessions and Cookies/);
  assert.equal(await page.evaluate(() => window.__stillHere), true, 'Back stayed on the site, without a reload');

  await page.goForward();
  await page.waitForURL('**' + NEXT_LESSON);
  await page.waitForFunction((title) => document.title === title, builtTitle(NEXT_LESSON));

  const entries = await page.evaluate(() => history.length);
  await page.locator(`#sidebar a.name[href="${NEXT_LESSON}"]`).click();
  assert.equal(await page.evaluate(() => history.length), entries, 'a click on the page you are already on adds no history entry');
  await context.close();
});

test('a YouTube link on a line of its own becomes a player that works under the real CSP', async () => {
  const { context, page, problems } = await open(LESSON, { withCsp: true });
  await context.route('**/01-sessions-and-cookies/README.md', async (route) => {
    const response = await route.fetch();
    // (the first line may end in \r\n, which `.` does not match)
    const text = (await response.text()).replace(/^(# [^\r\n]*\r?\n)/, `$1\n[Watch the walkthrough](https://youtu.be/${VIDEO_ID})\n`);
    await route.fulfill({ response, body: text });
  });
  await page.goto(BASE + LESSON, { waitUntil: 'networkidle' });
  await page.waitForSelector('#content .video');
  assert.equal(await page.locator('#content .video iframe').count(), 0, 'nothing is embedded until play is pressed');
  const loaded = await page.evaluate(async () => {
    const img = document.querySelector('#content .video img');
    if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; });
    return img.naturalWidth;
  });
  assert.ok(loaded > 0, 'the thumbnail is allowed by the policy and loads');
  assert.equal(await page.locator('#content .video .video-link').getAttribute('href'), `https://www.youtube.com/watch?v=${VIDEO_ID}`, 'it is still a link to the video');
  await page.click('#content .video .video-link');
  const frame = page.locator('#content .video iframe');
  await frame.waitFor();
  assert.match(await frame.getAttribute('src'), new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${VIDEO_ID}`));
  await page.waitForTimeout(1500);
  assert.deepEqual(problems.filter((p) => /Content Security Policy/i.test(p)), [], 'the policy blocks nothing the video needs');
  await context.close();
});

test('the landing page is short and clear: one thing to do first, the paths, the subjects, a YouTube link, and nothing that moves for anyone who opted out', async () => {
  const stats = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'site-stats.json'), 'utf8'));
  const moving = await open('/', { seenLanding: false });
  await moving.goto();
  await moving.page.getByRole('heading', { level: 1, name: HERO.headline }).waitFor();
  await moving.page.locator('.lp-video-strip .vid-card').first().waitFor();
  // The first screen has one primary action, and the numbers it states are the real ones.
  assert.equal(await moving.page.locator('.lp-cta .lp-btn-primary').count(), 1, 'one primary button');
  assert.ok((await moving.page.locator('.lp-facts').textContent()).includes(`${stats.modules.written.toLocaleString('en-US')} modules`));
  const slider = moving.page.getByRole('slider', { name: /Cache hit rate/ });
  await slider.press('End');
  assert.deepEqual(await moving.page.locator('.lp-panel dd').allTextContents(), ['1000', '0']);
  await slider.press('Home');
  assert.deepEqual(await moving.page.locator('.lp-panel dd').allTextContents(), ['0', '1000']);
  for (const path of stats.paths.filter((p) => p.flagship)) {
    assert.equal(await moving.page.getByRole('link', { name: 'View roadmap for ' + path.title }).getAttribute('href'), '/paths/' + path.id + '/');
  }
  // Every flagship path is a card, so the page cannot say "4" over six cards again; and the page is a handful of sections, not a brochure.
  assert.equal(await moving.page.locator('.lp-paths .lp-card').count(), stats.paths.filter((p) => p.flagship).length);
  assert.equal(await moving.page.locator('.lp-areas li').count(), config.content.curricula.length, 'one row for each subject');
  assert.equal(await moving.page.locator('.lp-route, .lp-incident-banner, .lp-inside').count(), 0, 'no milestone diagram, no incident banner, no feature brochure');
  assert.equal(await moving.page.locator('.lp-quick-learning .lp-panel h2').count(), 1, 'the cache experiment, below the paths');
  const sections = await moving.page.locator('.lp > section:not(.lp-hero) h2').allTextContents();
  assert.ok(sections.length <= 7, `a handful of sections, not a long scroll: ${sections.join(' | ')}`);
  assert.equal(await moving.page.locator('.lp-video-acts a[href*="youtube.com/@"]').count(), 1);
  assert.equal(await moving.page.locator('.lp-video-strip .vid-card').count(), 4, 'the newest videos are shown');
  assert.ok(await moving.page.locator('.site-footer a[href*="youtube.com/@"]').count() >= 1);
  await moving.page.click('.lp-video-acts button');
  await moving.page.waitForSelector('.vid-screen');
  assert.equal(new URL(moving.page.url()).pathname, '/videos/', 'the way to all of them opens the Videos page, at its own address');
  await moving.context.close();

  const still = await open('/', { seenLanding: false, motion: 'reduce' });
  await still.goto();
  await still.page.getByRole('heading', { level: 1, name: HERO.headline }).waitFor();
  const moving2 = await still.page.evaluate(() => [...document.querySelectorAll('.lp *')].filter((el) => { const s = getComputedStyle(el); return s.animationName !== 'none' && parseFloat(s.animationDuration) > 0; }).length);
  assert.equal(moving2, 0, 'nothing on the page animates');
  assert.equal(await still.page.evaluate(() => getComputedStyle(document.querySelector('#main') || document.body).scrollBehavior), 'auto');
  await still.context.close();
});

test('a module with a video shows it under the title, and a chapter starts the player there under the real CSP', async () => {
  const { context, page, problems } = await open(VIDEO_LESSON, { withCsp: true });
  await page.goto(BASE + VIDEO_LESSON, { waitUntil: 'networkidle' });
  await page.waitForSelector('.lecture .video');
  assert.equal(await page.locator('.lecture .video iframe').count(), 0, 'nothing is embedded until play is pressed');
  assert.equal(await page.locator('.lecture .video .video-link').getAttribute('href'), `https://www.youtube.com/watch?v=${VIDEO_LESSON_ID}`, 'it is still a link to the video');
  assert.ok(await page.locator('.lecture-chapter').count() >= 3, 'the chapters are listed');
  const notesFile = `${config.content.notes.folder}/${VIDEO_LESSON_NOTES}${config.content.notes.extension}`;
  assert.equal(await page.locator('.lecture-notes').getAttribute('href'), `/${notesFile}`, 'the video offers the PDF notes of its lesson');
  assert.equal(fs.readFileSync(path.join(ROOT, 'dist', notesFile)).subarray(0, 5).toString('latin1'), '%PDF-', 'and that file is a PDF in the build');
  assert.equal(await page.locator(`#sidebar .row[data-file="${VIDEO_LESSON.slice(1)}README.md"] .vid-tag`).count(), 1, 'the sidebar marks a module that has a video');

  const chapter = page.locator('.lecture-chapter').nth(2);
  const second = parseClock(await chapter.locator('.ts').textContent());
  assert.ok(second > 0);
  await chapter.click();
  await page.locator('.lecture .video iframe').waitFor();
  const src = await page.locator('.lecture .video iframe').getAttribute('src');
  assert.match(src, new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${VIDEO_LESSON_ID}\\?`));
  assert.ok(src.includes(`start=${second}`), 'the player starts at the chapter: ' + src);
  assert.equal(await chapter.getAttribute('aria-current'), 'true');

  await page.locator('.lecture-chapter').nth(0).click(); // back to the beginning: the player restarts without an offset
  await page.waitForFunction(() => !/start=/.test(document.querySelector('.lecture .video iframe')?.getAttribute('src') || 'start='));
  await page.waitForTimeout(1500);
  assert.deepEqual(problems.filter((p) => /Content Security Policy/i.test(p)), [], 'the policy blocks nothing the video needs');
  await context.close();
});

test('a written lecture has its video and its text', async () => {
  const written = await open(LECTURE);
  await written.goto();
  await written.page.waitForSelector('#content p');
  assert.equal(await written.page.title(), 'What Is System Design? HLD vs LLD · Backend Roadmap');
  assert.equal(await written.page.locator('.lecture .video').count(), 1);
  assert.ok(await written.page.locator('.lecture-chapter').count() >= 3);
  assert.ok(await written.page.locator('#content .codeblock').count() >= 4, 'the lecture has its code');
  assert.equal(await written.page.locator('.help-write').count(), 0, 'a written lecture does not ask for an author');
  await written.context.close();
});

test('a lecture whose text is still to come has the video and says so', NO_SOON, async () => {
  const soon = await open(SOON_LECTURE);
  await soon.goto();
  await soon.page.waitForSelector('.help-write');
  assert.equal(await soon.page.locator('.lecture .video').count(), 1, 'the video plays even though the text is not written yet');
  assert.ok(await soon.page.locator('.lecture-chapter').count() >= 3);
  await soon.context.close();
});

test('the Videos screen lists every video, filters them, and a card opens its module with the video at the top', async () => {
  const { videos } = publicVideos();
  const { context, page } = await open('/videos/');
  await page.goto(BASE + '/videos/', { waitUntil: 'networkidle' });
  await page.waitForSelector('.vid-card');
  assert.equal(await page.locator('.vid-card').count(), videos.length, 'every public video is listed, and none that is still scheduled');

  await page.click('.vid-chip:has-text("Phase 1")');
  assert.equal(await page.locator('.vid-card').count(), videos.filter((v) => v.playlist === 'phase-1').length);
  await page.click('.vid-chip:has-text("All")');
  assert.equal(await page.locator('.vid-card').count(), videos.length);

  // A video with a title of its own among the public ones, that belongs to a module: search for it, open its card.
  const one = videos.find((v) => v.file && videos.filter((w) => w.title.toLowerCase().includes(v.title.toLowerCase())).length === 1);
  await page.fill('.vid-filter input', one.title);
  await page.waitForFunction(() => document.querySelectorAll('.vid-card').length === 1);
  await page.click('.vid-card');
  await page.waitForSelector('.lecture .video');
  assert.equal(new URL(page.url()).pathname, `/${one.file.replace(/README\.md$/, '')}`);
  await context.close();
});

test('the built pages carry what search engines read', () => {
  const dist = path.join(ROOT, 'dist');
  assert.ok(fs.existsSync(dist), 'run `npm run build` first');
  const html = fs.readFileSync(path.join(dist, ...LESSON.split('/').filter(Boolean), 'index.html'), 'utf8');
  assert.match(html, /<title>[^<]{8,}<\/title>/);
  assert.doesNotMatch(builtTitle(LESSON), /^(Module|Lesson) \d+/, 'topic first');
  assert.match(html, new RegExp(`<link rel="canonical" href="${config.site.url}${LESSON}">`));
  assert.match(html, /<link rel="preload" href="\/backend\/03-authentication-and-authorization\/01-sessions-and-cookies\/README\.md" as="fetch" crossorigin>/);
  assert.match(html, /<link rel="preload" href="\/docs-index\.json" as="fetch" crossorigin>/);
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
  const article = ld['@graph'].find((x) => x['@type'] === 'TechArticle');
  assert.equal(article.author.name, config.developer.name);
  assert.ok(article.author.sameAs.includes(config.youtube.channel));
  assert.match(article.dateModified, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(html, /<nav aria-label="Previous and next">.*02-jwt-deep-dive/s);
  const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
  assert.ok((sitemap.match(/<lastmod>/g) || []).length > 500, 'the sitemap carries dates');
  const titles = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].length;
  assert.ok(titles > 600);
  assert.match(fs.readFileSync(path.join(ROOT, 'webapp/public/_headers'), 'utf8'), /\/\*\.md\s+X-Robots-Tag: noindex/);
  assert.ok(!/VideoObject/.test(html), 'a module without a video has no video data');
  const card = `${config.shareImage.dir}${LESSON.replace(/\/$/, '')}.png`;
  assert.match(html, new RegExp(`<meta property="og:image" content="${config.site.url}/${card}">`), 'and shares a card of its own');
  assert.match(html, new RegExp(`<meta property="og:image:width" content="${config.shareImage.width}">`));
  assert.match(html, new RegExp(`<meta name="twitter:image" content="${config.site.url}/${card}">`));
  assert.deepEqual(pngSize(path.join(dist, card)), { width: config.shareImage.width, height: config.shareImage.height }, 'and the card is a PNG of the size the page says');
  assert.equal(article.image, `${config.site.url}/${card}`, 'which the structured data names too');
});

test('a module with a video carries it in its built page: structured data, a plain link and a card for the preview', () => {
  const html = builtPage(VIDEO_LESSON);
  const video = ldOf(html)['@graph'].find((x) => x['@type'] === 'VideoObject');
  assert.equal(video.embedUrl, `https://www.youtube-nocookie.com/embed/${VIDEO_LESSON_ID}`);
  assert.equal(video.thumbnailUrl, `https://i.ytimg.com/vi/${VIDEO_LESSON_ID}/hqdefault.jpg`);
  assert.match(video.uploadDate, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.match(video.duration, /^PT(?:\d+H)?\d+M\d+S$/, 'an ISO 8601 duration, hours included (a full course runs over an hour)');
  assert.ok(video.name && video.description);
  assert.match(html, new RegExp(`<meta property="og:image" content="${config.site.url}/${config.shareImage.dir}${VIDEO_LESSON.replace(/\/$/, '')}\\.png">`));
  assert.ok(html.includes(`<section aria-label="Video"><p><a href="${watchPath(VIDEO_LESSON_VIDEO)}">`), 'the plain preview links to the local watch page');
  const { tree } = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'docs-index.json'), 'utf8'));
  const marked = [];
  (function walk(nodes) { for (const n of nodes) { if (n.videos) marked.push(n.file); walk(n.children || []); } })(tree);
  assert.ok(marked.includes(`${VIDEO_LESSON.slice(1)}README.md`), 'the module index records which modules have a video');
});

test('a lecture whose text is not written yet is a page about its video: indexed, in the sitemap, described by the video', NO_SOON, () => {
  const html = builtPage(SOON_LECTURE);
  assert.doesNotMatch(html, /<meta name="robots"/, 'it is not kept out of search results');
  assert.match(fs.readFileSync(path.join(ROOT, 'dist', 'sitemap.xml'), 'utf8'), new RegExp(`<loc>${config.site.url}${SOON_LECTURE}</loc>`));
  const graph = ldOf(html)['@graph'];
  assert.ok(graph.some((x) => x['@type'] === 'WebPage') && !graph.some((x) => x['@type'] === 'TechArticle'), 'it is a page, not an article');
  assert.ok(graph.some((x) => x['@type'] === 'VideoObject'));
  const description = /<meta name="description" content="([^"]*)">/.exec(html)[1];
  assert.ok(description.length > 40, 'described by what the video says about itself');
  assert.match(html, new RegExp(`<meta property="og:image" content="${config.site.url}/${config.shareImage.dir}${SOON_LECTURE.replace(/\/$/, '')}\\.png">`));
  const track = `/${SOON_LECTURE.split('/').filter(Boolean).slice(0, 2).join('/')}/`;
  assert.match(builtPage(track), new RegExp(`<a href="${SOON_LECTURE}">`), 'and its track links to it, so a crawler can find it');
});

test('an unwritten module with no video stays out of search results and keeps the site picture', NO_UNWRITTEN, () => {
  const unwritten = UNWRITTEN_NO_VIDEO;
  const html = builtPage(unwritten);
  assert.match(html, /<meta name="robots" content="noindex, follow">/);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'dist', 'sitemap.xml'), 'utf8'), new RegExp(`<loc>${config.site.url}${unwritten}</loc>`));
  assert.match(html, new RegExp(`<meta property="og:image" content="${config.site.url}${config.site.socialImage}">`));
  assert.ok(!fs.existsSync(path.join(ROOT, 'dist', config.shareImage.dir, ...unwritten.split('/').filter(Boolean)) + '.png'));
});

test('every curriculum\'s own page is indexed and in the sitemap (an overview is not mistaken for an unwritten module)', () => {
  const sitemap = fs.readFileSync(path.join(ROOT, 'dist', 'sitemap.xml'), 'utf8');
  for (const curriculum of config.content.curricula) {
    assert.doesNotMatch(builtPage(`/${curriculum}/`), /<meta name="robots" content="noindex/, `/${curriculum}/ is kept out of search results`);
    assert.match(sitemap, new RegExp(`<loc>${config.site.url}/${curriculum}/</loc>`), `/${curriculum}/ is in the sitemap`);
  }
});

test('the home page has something to read without JavaScript: a headline, sections, the real count and links in', () => {
  const html = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8');
  const stats = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'site-stats.json'), 'utf8'));
  assert.equal((html.match(/<h1>/g) || []).length, 1);
  assert.ok((html.match(/<h2>/g) || []).length >= 4, 'it has sections');
  const description = /<meta name="description" content="([^"]*)">/.exec(html)[1];
  // The page writes the count with a thousands separator (webapp/src/config/landing.js: "1,150 modules"), so the test does too; without it this
  // passed while the site had fewer than 1,000 written modules and failed the day it passed that.
  assert.ok(description.includes(`${stats.modules.written.toLocaleString('en-US')} modules`), 'the description carries the real number of modules');
  assert.ok(description.length <= 160);
  for (const curriculum of config.content.curricula) assert.match(html, new RegExp(`<a href="/${curriculum}/">`), `it links to ${curriculum}`);
  for (const path of stats.paths) {
    assert.ok(html.includes('href="/paths/' + path.id + '/"'), path.title);
    assert.ok(html.includes('href="/' + path.start.replace(/README\.md$/, '') + '">Start this path</a>'), path.start);
  }
  const site = ldOf(html)['@graph'].find((x) => x['@type'] === 'WebSite');
  assert.equal(site.description, description);
  assert.match(html, new RegExp(`<meta property="og:image" content="${config.site.url}${config.site.socialImage}">`), 'it keeps the site\'s own picture');
});

test('the sidebar shows one area of the library at a time: its header, its tracks under headings, and a switcher that follows what is read', async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content p');
  const pressed = () => page.locator('#areaRow button[aria-pressed="true"]').allTextContents();
  assert.deepEqual(await pressed(), ['Backend'], 'a lesson opens in its own area');
  assert.equal((await page.locator('.area-head__name').textContent()).trim(), 'Backend Engineering');
  assert.match(await page.locator('.area-head__count').textContent(), /^\d+ of \d+ modules done$/);
  const headings = await page.locator('#tree .tree-group__label').allTextContents();
  assert.ok(headings.includes('The request path') && headings.includes('Data and speed'), 'the tracks are grouped under headings: ' + headings.join(', '));
  assert.equal(await page.locator(`#tree a.name[href="${LESSON}"]`).count(), 1, 'the lesson being read is in the tree');
  assert.equal(await page.locator('#tree a.name[href^="/genai/"]').count(), 0, 'another area is not');

  await page.locator('#areaRow button', { hasText: 'GenAI' }).click();
  await page.waitForFunction(() => document.querySelector('.area-head__name')?.textContent.trim() === 'GenAI Engineering');
  assert.deepEqual(await pressed(), ['GenAI']);
  assert.ok((await page.locator('#tree .tree-group__label').allTextContents()).includes('Agents'), 'each area has its own headings');

  await page.locator('#areaRow button', { hasText: 'All areas' }).click();
  await page.waitForFunction(() => !document.querySelector('.area-head'));
  assert.equal(await page.locator('#tree > li.node').count(), config.content.curricula.length, 'every area is one row');
  assert.equal((await page.locator('#tree > li.node .name').first().textContent()).replace(/\s+/g, ' ').trim(), config.content.areas[config.content.curricula[0]].label, 'named as the config says');

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#content p');
  assert.deepEqual(await pressed(), ['All areas'], 'what the reader picked is remembered');
  await context.close();
});

test('opening a lesson of another area moves the switcher there, so the lesson never vanishes from the tree', async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content p');
  await page.locator('#areaRow button', { hasText: 'Backend' }).click(); // a pick of its own, not just the default
  await page.evaluate(() => { location.assign('/genai/05-gpus-and-genai-hardware/05-calculating-a-models-memory-requirements/'); });
  await page.waitForSelector('#content p');
  assert.deepEqual(await page.locator('#areaRow button[aria-pressed="true"]').allTextContents(), ['GenAI']);
  assert.equal(await page.locator('#tree a.name[aria-current="page"]').count(), 1, 'the open lesson is in the tree');
  await context.close();
});

test('focus mode: the F key or the button leaves only the lesson and says how long is left, it holds from page to page and after a reload, and only on a lesson', async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content p');
  const shown = (selector) => page.locator(selector).first().isVisible();
  const chrome = ['#topbar', '#destRail', '#sidebar', '#toc'];
  assert.equal(await page.evaluate(() => document.documentElement.dataset.focus || ''), '', 'it is not on until it is asked for');
  assert.equal(await page.getByRole('button', { name: 'Focus mode' }).getAttribute('aria-pressed'), 'false');
  for (const selector of chrome) assert.ok(await shown(selector), `${selector} is there`);

  await page.getByRole('button', { name: 'Focus mode' }).click();
  await page.locator('.focus-bar').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.focus), '1');
  for (const selector of chrome) assert.ok(!(await shown(selector)), `${selector} is hidden in focus mode`);
  assert.ok(await shown('#content p'), 'the lesson is still there');
  assert.equal(await page.locator('#metaRow').getByRole('button', { name: 'Leave focus mode' }).getAttribute('aria-pressed'), 'true', 'the button in the lesson header says it is on');
  assert.match(await page.locator('.focus-bar__left').innerText(), /^(About \d+ min left|Under a minute left)$/);
  const before = Number((await page.locator('.focus-bar__left').innerText()).match(/\d+/)?.[0] ?? 1);

  // The time left goes down as the lesson is read, and says so at the end.
  await page.evaluate(() => { const m = document.querySelector('#main'); m.scrollTop = (m.scrollHeight - m.clientHeight) * 0.6; });
  await page.waitForFunction((was) => { const t = document.querySelector('.focus-bar__left').textContent; const n = Number((t.match(/\d+/) || [1])[0]); return n < was || /Under a minute/.test(t); }, before);
  await page.evaluate(() => { const m = document.querySelector('#main'); m.scrollTop = m.scrollHeight; });
  await page.waitForFunction(() => document.querySelector('.focus-bar__left').textContent === 'You have reached the end');

  // It is kept: a reload is still in focus mode. F leaves it, and F is a key only when the reader is not typing.
  await page.reload();
  await page.waitForSelector('#content p');
  await page.locator('.focus-bar').waitFor();
  await page.keyboard.press('f');
  await page.waitForFunction(() => !document.documentElement.dataset.focus);
  for (const selector of chrome) assert.ok(await shown(selector), `${selector} is back`);
  assert.equal(await page.locator('.focus-bar').count(), 0);
  await page.keyboard.press('f');
  await page.locator('.focus-bar').waitFor();
  await page.getByRole('button', { name: 'Leave focus mode' }).first().click();
  await page.waitForFunction(() => !document.documentElement.dataset.focus);
  await page.keyboard.press('f');
  await page.locator('.focus-bar').waitFor();

  // Another lesson keeps it; a screen that is not a lesson never has it, so there is always a way around the site.
  await page.goto(`${BASE}${NEXT_LESSON}`);
  await page.waitForSelector('#content p');
  await page.locator('.focus-bar').waitFor();
  await page.goto(`${BASE}/practice/`);
  await page.waitForSelector('.pr-screen');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.focus || ''), '', 'Practice keeps its navigation');
  assert.ok(await shown('#topbar'));
  await context.close();
});

test('a focus session counts down on the clock, survives a reload, can be stopped without counting, and when it ends it is a mark that counts for the day', async () => {
  const { context, page, goto } = await open(LESSON);
  await goto();
  await page.waitForSelector('#content p');
  await page.keyboard.press('f');
  await page.locator('.focus-bar').waitFor();

  await page.getByRole('button', { name: 'Start a 25-minute session' }).click();
  const timer = page.getByRole('timer', { name: 'Focus session' });
  await timer.waitFor();
  assert.match(await timer.innerText(), /^2[45]:\d\d$/);
  await page.reload();
  await page.waitForSelector('#content p');
  await page.getByRole('timer', { name: 'Focus session' }).waitFor();
  await page.getByRole('button', { name: 'Stop the session' }).click();
  await page.getByText('Session stopped. It was not counted.').waitFor();
  assert.equal(await page.getByRole('timer').count(), 0);
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), config.storage.focusSession), '', 'nothing is left running');

  // A session that has two seconds to go (its start is what is kept) ends on its own.
  await page.evaluate(({ key, at }) => localStorage.setItem(key, String(at)), { key: config.storage.focusSession, at: Date.now() - 25 * 60000 + 2000 });
  await page.reload();
  await page.waitForSelector('#content p');
  await page.getByText('25-minute focus session done. It counts towards today\'s goal.').waitFor({ timeout: 10000 });
  assert.equal(await page.getByRole('timer').count(), 0, 'the clock is gone');
  const marks = await page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('docs-progress', 1);
    open.onsuccess = () => { const all = open.result.transaction('status', 'readonly').objectStore('status').getAll(); all.onsuccess = () => resolve(all.result); };
  }));
  const sessions = marks.filter((row) => row.path.startsWith(config.progressKeys.focus));
  assert.equal(sessions.length, 1, 'one session, one mark');
  assert.equal(sessions[0].status, 'done');
  await context.close();
});
