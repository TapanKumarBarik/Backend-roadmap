// The coding workspace, in a real browser: the frame (full screen, dividers that are remembered and can be moved with the keys, tabs on a phone), the results
// (the first failure pinned with what was expected and what came back, what the code printed apart from the tests), a test case of one's own, the previous and next
// problem and the list, the editor's settings, the timer, the statement's parts and the card that follows a solve. The problems are the real ones from content/ and
// the API answers inside the test process (support.mjs), as in code.e2e.mjs.
//
// Same setup as site.e2e.mjs: a built site being served (`npm run build && npm run preview`) and a browser.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, answerApiInProcess, launchBrowser, openPage } from './support.mjs';
import practiceContent from '../../api/generated/practice-content.json' with { type: 'json' };
import site from '../../site.config.json' with { type: 'json' };

let browser;
before(async () => { browser = await launchBrowser(); });
after(async () => { await browser.close(); });

const real = (problems) => problems.filter((p) => !/Failed to load resource/.test(p));
const SLUG = 'two-sum';
const PROBLEM = practiceContent.code[SLUG];
const READY = { timeout: 90000 }; // Python is downloaded and started the first time
const LADDER = 'lld-library-2';
const SQL_SLUG = 'cheap-products';
const WORKSPACE_KEY = site.storage.codeWorkspace;
const TIMES_KEY = site.storage.codeTimes;

async function open(url, { email = null, ...options } = {}) {
  const opened = await openPage(browser, url, { withCsp: !process.env.E2E_NO_CSP, ...options });
  const env = await answerApiInProcess(opened.context, { email });
  return { ...opened, env };
}

/** Progress marks into the page's own storage before the app is opened (as code.e2e.mjs does). */
async function seed(page, marks) {
  await page.goto(`${BASE}/robots.txt`);
  await page.evaluate(async (rows) => {
    await new Promise((resolve) => {
      const req = indexedDB.open('docs-progress', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('status', { keyPath: 'path' });
      req.onsuccess = () => {
        const tx = req.result.transaction('status', 'readwrite');
        rows.forEach(([path, status]) => tx.objectStore('status').put({ path, status, updatedAt: new Date().toISOString() }));
        tx.oncomplete = () => { req.result.close(); resolve(); };
      };
    });
  }, Object.entries(marks));
}

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
const runButton = (page) => page.getByRole('button', { name: 'Run tests' });
const readyToRun = async (page) => { await page.locator('.cw').waitFor(); await runButton(page).waitFor(READY); };

test('full screen: F turns it on and Esc off, it covers the window and nothing behind it can be reached, it is remembered, and typing an f in the editor does not trigger it', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`, { width: 1280, height: 800 });
  await goto();
  await readyToRun(page);
  assert.equal(await page.locator('.cw.is-full').count(), 0, 'off by default');
  const bar = await page.locator('#topbar').boundingBox();
  assert.ok(bar && bar.height > 0, 'the site\'s top bar is there while it is off');
  const before = await page.locator('.cw').boundingBox();
  assert.ok(before.width < 1280 && before.y > bar.y, 'inside the page, below the top bar');

  await page.locator('.ce-input').click();
  await page.keyboard.type('def f(x): return x # f f f');
  assert.equal(await page.locator('.cw.is-full').count(), 0, 'an f typed in the editor is just an f');
  await page.locator('.cp-head h2').click();
  await page.keyboard.press('f');
  await page.locator('.cw.is-full').waitFor();
  const box = await page.locator('.cw').boundingBox();
  assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 1280, 800], 'it fills the window');
  assert.equal(await page.locator('#topbar').evaluate((el) => el.inert || !!el.closest('[inert]')), true, 'the page behind cannot be tabbed to');
  assert.deepEqual((await stored(page, WORKSPACE_KEY)).fullscreen, true, 'and the choice is kept');

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.cw.is-full').waitFor();
  assert.equal((await page.locator('.cw').boundingBox()).width, 1280, 'it is still full screen after a reload');
  await page.getByRole('button', { name: 'Leave full screen' }).click();
  await page.locator('.cw.is-full').waitFor({ state: 'detached' });
  assert.equal(await page.locator('#topbar').evaluate((el) => el.inert || !!el.closest('[inert]')), false, 'the page is back');
  await page.keyboard.press('f');
  await page.locator('.cw.is-full').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.cw.is-full').waitFor({ state: 'detached' });
  assert.equal((await stored(page, WORKSPACE_KEY)).fullscreen, false);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('the dividers move with the arrow keys and with the mouse, say where they are, are remembered, and go back on a double-click', async () => {
  const { context, page, goto } = await open(`/practice/code/${SLUG}/`, { width: 1280, height: 900 });
  await goto();
  await page.locator('.cw').waitFor();
  const side = page.getByRole('separator', { name: /Width of the problem/ });
  const below = page.getByRole('separator', { name: /Height of the results/ });
  assert.equal(await side.getAttribute('aria-orientation'), 'vertical');
  assert.equal(await below.getAttribute('aria-orientation'), 'horizontal');
  const start = Number(await side.getAttribute('aria-valuenow'));
  const startBox = await page.locator('.cw-left').boundingBox();
  await side.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.ok(Number(await side.getAttribute('aria-valuenow')) > start, 'Right makes the problem wider');
  assert.ok((await page.locator('.cw-left').boundingBox()).width > startBox.width);
  await page.keyboard.press('Home');
  assert.equal(Number(await side.getAttribute('aria-valuenow')), Number(await side.getAttribute('aria-valuemin')));

  const resultsStart = Number(await below.getAttribute('aria-valuenow'));
  await page.waitForTimeout(500); // let the page settle, so the divider is where it was measured
  const at = await below.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + 5);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2, at.y - 160, { steps: 8 });
  await page.mouse.up();
  assert.ok(Number(await below.getAttribute('aria-valuenow')) > resultsStart, 'dragging the divider up makes the results taller');
  const kept = await stored(page, WORKSPACE_KEY);
  assert.equal(kept.leftPct, Number(await side.getAttribute('aria-valuemin')));
  assert.equal(kept.resultsPct, Number(await below.getAttribute('aria-valuenow')));

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.cw').waitFor();
  assert.equal(Number(await below.getAttribute('aria-valuenow')), kept.resultsPct, 'the height is there after a reload');
  await side.dblclick();
  await below.dblclick();
  assert.equal(Number(await side.getAttribute('aria-valuenow')), start, 'a double-click puts the divider back');
  assert.equal(Number(await below.getAttribute('aria-valuenow')), resultsStart);
  await context.close();
});

test('the editor is as tall as the problem beside it, and shows a screenful of lines by default', async () => {
  const { context, page, goto } = await open(`/practice/code/${LADDER}/`, { width: 1280, height: 720 });
  await goto();
  await page.locator('.cw').waitFor();
  const [left, right, editor] = await Promise.all([page.locator('.cw-left').boundingBox(), page.locator('.cw-right').boundingBox(), page.locator('.ce-scroll').boundingBox()]);
  assert.equal(Math.round(left.height), Math.round(right.height), 'both columns are as tall as each other');
  assert.equal(Math.round(left.y), Math.round(right.y), 'and start at the same place');
  assert.ok(editor.height >= 25 * 20 - 10, `the editor shows about 25 lines or more (it is ${editor.height}px tall)`);
  const results = await page.locator('.cw-bottom').boundingBox();
  assert.ok(results.height < right.height * 0.35, 'the results are a compact strip until there is something to read');
  await context.close();
});

test('on a phone the workspace is three tabs, the editor does not scroll the page sideways, and running opens the results', async () => {
  const { context, page, goto } = await open(`/practice/code/${SLUG}/`, { width: 390, height: 844 });
  await goto();
  await page.locator('.cw-tabs').waitFor();
  const tabs = page.locator('.cw-tabs [role="tab"]');
  assert.deepEqual(await tabs.allInnerTexts(), ['Description', 'Code', 'Results']);
  assert.equal(await page.locator('.ce-input').isVisible(), false, 'only the chosen part is shown');
  await page.getByRole('tab', { name: 'Code' }).click();
  await page.locator('.ce-input').waitFor();
  await page.locator('.ce-input').fill(`${PROBLEM.starter}\n# ${'a very long comment '.repeat(30)}`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'the page does not scroll sideways');
  await runButton(page).waitFor(READY);
  await runButton(page).click();
  await page.locator('.cp-summary').waitFor();
  assert.equal(await page.locator('#cw-tab-results').getAttribute('aria-selected'), 'true', 'a run shows its results');
  await page.getByRole('tab', { name: 'Description' }).click();
  await page.locator('.cw-statement').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await context.close();
});

test('a failed run pins the first failure with what was expected and what came back, every test says passed or failed in words, and what the code printed is kept apart', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await readyToRun(page);
  assert.equal(await page.getByRole('tab', { name: 'Your output' }).count(), 0, 'no output tab until something was printed');
  await page.locator('.ce-input').fill(`print("hello from my code")\n${PROBLEM.starter}`);
  await runButton(page).click();
  await page.locator('.cw-pin').waitFor();
  const pin = await page.locator('.cw-pin').innerText();
  assert.match(pin, /first failure/i);
  assert.match(pin, /expected\s*\[0, 1\]\s*got\s*None/i);
  assert.ok(await page.locator('.cw-pin .cw-val__diff').count() >= 2, 'what differs is marked on both lines');
  const rows = await page.locator('.cp-test').allInnerTexts();
  assert.ok(rows.length >= 3);
  assert.ok(rows.every((r) => /passed|failed/i.test(r)), 'each test says so in words, not only in colour');
  assert.match(await page.locator('.cp-summary').innerText(), /0 of \d+ tests pass/);
  assert.match(await page.locator('.cp-took').innerText(), /ms$/, 'and how long it took');

  await page.getByRole('tab', { name: 'Your output' }).click();
  assert.equal((await page.locator('.cw-printed').innerText()).trim(), 'hello from my code', 'what the code printed, and nothing the tests wrote');
  await page.getByRole('tab', { name: 'Results' }).click();

  await page.locator('.ce-input').fill(PROBLEM.solution);
  await runButton(page).click();
  await page.locator('.cp-summary.is-pass').waitFor();
  assert.equal(await page.locator('.cw-pin').count(), 0, 'nothing is pinned when everything passes');
  assert.ok((await page.locator('.cp-test.is-pass').count()) >= 3);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('a test case of one\'s own runs the code on a typed input without running the tests; a SQL problem has no such tab', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await readyToRun(page);
  await page.locator('.ce-input').fill(PROBLEM.solution);
  await page.getByRole('tab', { name: 'Test case' }).click();
  await page.locator('#cw-custom-input').fill('two_sum([2, 7, 11, 15], 9)');
  await page.getByRole('button', { name: 'Run test case' }).click();
  await page.locator('.cw-custom__out pre').waitFor(READY);
  assert.equal((await page.locator('.cw-custom__out pre').innerText()).trim(), '[0, 1]');
  assert.equal(await page.locator('.cp-summary').count(), 0, 'the tests did not run');
  assert.equal(await page.locator('.cw-solved').count(), 0, 'and it is not an attempt');

  await page.locator('#cw-custom-input').fill('x = two_sum([1, 2], 3)\nprint("got", x)\n1 / 0');
  await page.locator('#cw-custom-input').press('Control+Enter');
  await page.locator('.cw-custom__out .cp-problem').waitFor();
  assert.match(await page.locator('.cw-custom__out').innerText(), /got \[0, 1\]/, 'what was printed before the error is kept');
  assert.match(await page.locator('.cw-custom__out .cp-problem').innerText(), /ZeroDivisionError/);
  assert.deepEqual(real(problems), []);
  await context.close();

  const sql = await open(`/practice/code/${SQL_SLUG}/`);
  await sql.goto();
  await sql.page.locator('.cw-results').waitFor();
  assert.equal(await sql.page.getByRole('tab', { name: 'Test case' }).count(), 0, 'a query is judged on its data: the tab is not offered');
  await sql.context.close();
});

test('a problem on a ladder says which step it is, links to the step before and after, and the list shows what is solved and opens another problem', async () => {
  const { context, page } = await open('/practice/');
  await seed(page, { 'practice/code/lld-library-1': 'done' });
  await page.goto(`${BASE}/practice/code/${LADDER}/`, { waitUntil: 'networkidle' });
  await page.locator('.cw-nav').waitFor();
  assert.match(await page.locator('.cw-nav__pos').innerText(), /Step 2 of 3\s*Library Lending/);
  assert.equal(await page.getByRole('link', { name: /^Previous problem/ }).getAttribute('href'), '/practice/code/lld-library-1/');
  assert.equal(await page.getByRole('link', { name: /^Next problem/ }).getAttribute('href'), '/practice/code/lld-library-3/');

  await page.getByRole('button', { name: 'All problems' }).click();
  const drawer = page.getByRole('dialog', { name: /Problems in/ });
  await drawer.waitFor();
  assert.match(await drawer.locator('.cw-drawer__item.is-done').first().innerText(), /Library Lending, Step 1/, 'a solved problem is ticked');
  assert.equal(await drawer.locator('.cw-drawer__item[aria-current="true"]').first().innerText().then((t) => /Step 2/.test(t)), true, 'and the one open is marked');
  assert.match(await drawer.getByText(/\d+ of \d+ solved/).innerText(), /^1 of \d+ solved/);
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'detached' });

  await page.getByRole('button', { name: 'All problems' }).click();
  await page.getByRole('dialog', { name: /Problems in/ }).getByRole('link', { name: /Library Lending, Step 3/ }).first().click();
  await page.getByRole('heading', { level: 2, name: 'Library Lending, Step 3' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/practice/code/lld-library-3/');
  await context.close();
});

test('the editor\'s size, wrapping and tab size are chosen in one place and kept; wrapped lines keep their line numbers in step', async () => {
  const { context, page, goto } = await open(`/practice/code/${SLUG}/`, { width: 1280, height: 900 });
  await goto();
  await page.locator('.cw').waitFor();
  const font = () => page.locator('.ce-hl code').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const start = await font();
  await page.getByRole('button', { name: 'Editor settings' }).click();
  await page.getByRole('button', { name: 'Larger text' }).click();
  await page.getByRole('button', { name: 'Larger text' }).click();
  assert.equal(await font(), start + 2);
  await page.getByRole('group', { name: /Tab size/ }).getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('group', { name: /Wrap long lines/ }).getByRole('button', { name: 'On' }).click();
  await page.keyboard.press('Escape');

  await page.locator('.ce-input').fill(`short\n${'word '.repeat(60)}\nshort again`);
  assert.equal(await page.locator('.ce--wrap').count(), 1);
  assert.equal(await page.locator('.ce-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true, 'a long line wraps instead of scrolling sideways');
  const numbers = await page.locator('.ce-gutter span').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
  assert.equal(numbers.length, 3);
  assert.ok(numbers[1] > numbers[0] * 2, 'the line number of a wrapped line is as tall as the line');
  await page.locator('.ce-input').click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Tab');
  assert.match(await page.locator('.ce-input').inputValue(), /^ {2}short/, 'Tab puts in the chosen number of spaces');

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.cw').waitFor();
  assert.equal(await font(), start + 2, 'the size is kept');
  assert.equal(await page.locator('.ce--wrap').count(), 1, 'and so is wrapping');
  await page.getByRole('button', { name: 'Editor settings' }).click();
  await page.getByRole('group', { name: 'Editor colours' }).getByRole('button', { name: 'Dark' }).click();
  assert.equal(await page.locator('.ce').getAttribute('data-theme'), 'dark');
  await page.getByRole('button', { name: 'Reset the layout' }).click();
  assert.equal(await font(), start, 'the layout can be put back');
  await context.close();
});

test('the shortcut sheet opens with ? and lists the keys', async () => {
  const { context, page, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await page.locator('.cw').waitFor();
  await page.locator('.cp-head h2').click();
  await page.keyboard.press('?');
  const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await sheet.waitFor();
  const text = await sheet.innerText();
  for (const word of ['Enter', 'Esc', 'full screen']) assert.match(text, new RegExp(word, 'i'));
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'detached' });
  await context.close();
});

test('the timer is off until it is chosen, shows nothing nagging, and a solve with it on keeps the best time', async () => {
  const { context, page, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await readyToRun(page);
  assert.equal(await page.locator('.cw-timer .cw-btn__text').count(), 0, 'no clock is shown by default');
  await page.getByRole('button', { name: 'Timer for this problem' }).click();
  await page.getByRole('button', { name: 'Stopwatch' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(2200);
  assert.match(await page.locator('.cw-timer .cw-btn__text').innerText(), /^0:0[2-9]$/, 'the toolbar shows the time');
  await page.keyboard.press('Escape');
  await page.locator('.ce-input').fill(PROBLEM.solution);
  await runButton(page).click();
  await page.locator('.cw-solved').waitFor();
  assert.match(await page.locator('.cw-solved').innerText(), /Solved in 0:0\d/);
  const times = await stored(page, TIMES_KEY);
  assert.ok(times[SLUG] >= 1000, 'the time is kept on this device');
  await context.close();
});

test('the statement\'s parts fold away, a long one has a table of contents, and its code blocks can be copied', async () => {
  const { context, page, goto } = await open(`/practice/code/${LADDER}/`);
  await goto();
  await page.locator('.cw-statement').waitFor();
  const first = page.locator('.cw-part__toggle').first();
  assert.equal(await first.getAttribute('aria-expanded'), 'true');
  const body = page.locator(`#${await first.getAttribute('aria-controls')}`);
  assert.equal(await body.isVisible(), true);
  await first.click();
  assert.equal(await first.getAttribute('aria-expanded'), 'false');
  assert.equal(await body.isVisible(), false);
  const toc = page.getByRole('navigation', { name: 'On this page' });
  await toc.waitFor();
  await toc.getByRole('button', { name: 'What changes' }).click();
  assert.equal(await first.getAttribute('aria-expanded'), 'true', 'a link in the contents opens the part it names');
  await toc.getByRole('button', { name: 'Collapse all' }).click();
  assert.equal(await page.locator('.cw-part__toggle[aria-expanded="true"]').count(), 0);
  await toc.getByRole('button', { name: 'Expand all' }).click();
  assert.ok(await page.locator('.cw-statement .codeblock .cb-copy').count() > 0, 'a code block has its Copy button');
  await context.close();

  const short = await open(`/practice/code/${SLUG}/`);
  await short.goto();
  await short.page.locator('.cw-statement').waitFor();
  assert.equal(await short.page.getByRole('navigation', { name: 'On this page' }).count(), 0, 'a short statement has no contents');
  await short.context.close();
});

test('solving a problem shows the card with what was earned, the next steps and a review in a few days, which goes into the review queue', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await readyToRun(page);
  await page.locator('.ce-input').fill(PROBLEM.solution);
  await runButton(page).click();
  const band = page.locator('.cw-solved');
  await band.waitFor();
  assert.match(await band.innerText(), /\+\d+ XP/);
  assert.ok(await band.getByRole('button', { name: /^Next problem/ }).count() > 0, 'the next problem is offered');
  assert.ok(await band.getByRole('button', { name: /^A related problem/ }).count() > 0, 'and a related one');
  await band.getByRole('button', { name: /^Review in \d+ days/ }).click();
  await band.getByText(/You will be reminded on \d{4}-\d{2}-\d{2}/).waitFor();
  const review = await stored(page, site.storage.review);
  assert.equal(review[`c:${SLUG}`].box, 1, 'it is in the second box of the review queue');
  await band.getByRole('button', { name: 'Hide this' }).click();
  assert.equal(await band.count(), 0);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('with reduced motion nothing on the workspace animates in', async () => {
  const { context, page, goto } = await open(`/practice/code/${LADDER}/`, { motion: 'reduce' });
  await goto();
  await page.locator('.cw').waitFor();
  await page.getByRole('button', { name: 'All problems' }).click();
  const name = await page.locator('.cw-drawer').evaluate((el) => getComputedStyle(el).animationName);
  assert.equal(name, 'none');
  await context.close();
});
