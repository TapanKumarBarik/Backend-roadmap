// Coding practice, in a real browser: a problem's Python is run in the page (Pyodide, in a worker) under the site's real Content-Security-Policy,
// the results say which tests fail and why, a solved problem is saved as progress and earns XP, and the practice hub and the daily drill around it
// work. The API behind the page is the real one, answering inside the test process (support.mjs), with the real problems and quizzes from content/.
//
// Same setup as site.e2e.mjs: a built site being served (`npm run build && npm run preview`) and a browser.

import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, answerApiInProcess, launchBrowser, openPage } from './support.mjs';
import fs from 'node:fs';
import path from 'node:path';
import practiceContent from '../../api/generated/practice-content.json' with { type: 'json' };
import { CONTENT_ROOT } from '../../scripts/lib/config.mjs';
import { moduleUrl } from '../../webapp/src/lib/curriculum/moduleUrl.js';
import { importedModules, isRunnable } from '../../webapp/src/lib/practice/runnable.js';
import game from '../../game.config.json' with { type: 'json' };
import site from '../../site.config.json' with { type: 'json' };

let browser;
before(async () => { browser = await launchBrowser(); });
after(async () => { await browser.close(); });

const real = (problems) => problems.filter((p) => !/Failed to load resource/.test(p));
const SLUG = 'two-sum';
const PROBLEM = practiceContent.code[SLUG];
const READY = { timeout: 90000 }; // Python is downloaded and started the first time

/** The page on `url`, with the real Content-Security-Policy applied (Python must start under it), signed out unless `email` says who is signed in. */
async function open(url, { email = null, ...options } = {}) {
  const opened = await openPage(browser, url, { withCsp: !process.env.E2E_NO_CSP, ...options }); // E2E_NO_CSP=1 for a development server, whose own scripts the policy would block
  const env = await answerApiInProcess(opened.context, { email });
  return { ...opened, env };
}

/** Puts progress marks into the page's own storage before the app is opened, as a reader who has done some work. */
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

/** What the page has saved as progress: { path: status }. */
const savedMarks = (page) => page.evaluate(() => new Promise((resolve) => {
  const req = indexedDB.open('docs-progress');
  req.onsuccess = () => {
    const all = req.result.transaction('status').objectStore('status').getAll();
    all.onsuccess = () => { req.result.close(); resolve(Object.fromEntries(all.result.map((r) => [r.path, r.status]))); };
  };
}));

async function until(read, message) {
  for (let i = 0; i < 80; i++) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(message);
  return null;
}

const runButton = (page) => page.getByRole('button', { name: 'Run tests' });
const SQL_SLUG = 'cheap-products';
const SQL_PROBLEM = practiceContent.code[SQL_SLUG];
const queryButton = (page) => page.getByRole('button', { name: 'Run query' });

test('a coding problem runs the learner\'s Python in the page under the real Content-Security-Policy, says which tests fail and why, and is solved when they all pass', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await page.getByRole('heading', { level: 2, name: PROBLEM.title }).waitFor();
  assert.match(await page.locator('.cp-statement').innerText(), /indices of the two numbers/);
  assert.equal(await page.locator('.ce-input').inputValue(), PROBLEM.starter, 'the editor starts with the starting code');
  assert.doesNotMatch(await page.locator('body').innerText(), /seen\[target - x\]/, 'the solution is not on the page before it is asked for');

  await runButton(page).waitFor(READY);
  await runButton(page).click();
  await page.locator('.cp-test.is-fail').first().waitFor();
  assert.match(await page.locator('.cp-summary').innerText(), /\d+ of \d+ tests pass/);
  assert.match(await page.locator('.cw-pin .cw-diff').innerText(), /expected\s*\[0, 1\]\s*got\s*None/i, 'a failure says what was expected and what came back');
  assert.equal(await page.locator('.cp-solved').count(), 0, 'not solved yet');
  await until(async () => (await savedMarks(page))[`practice/code/${SLUG}`] === 'wip', 'trying it is kept as "tried"');

  await page.locator('.ce-input').fill(PROBLEM.solution);
  await runButton(page).click();
  await page.getByText('All tests pass').waitFor();
  assert.equal(await page.locator('.cp-test.is-fail').count(), 0);
  await page.locator('.cp-solved').waitFor();
  await until(async () => (await savedMarks(page))[`practice/code/${SLUG}`] === 'done', 'a solved problem is saved as progress');
  await page.getByText(`+${game.xp.problem} XP`).first().waitFor();
  assert.ok(await page.getByRole('button', { name: /^Next problem/ }).count() > 0, 'it offers the next problem');
  assert.ok(await page.locator('.cp-state.is-done').count() > 0, 'the title says it is solved');

  await page.getByRole('tab', { name: 'Solution' }).click();
  await page.getByRole('button', { name: 'Compare yours with the model solution' }).click();
  await page.locator('.cp-panel', { hasText: 'Model solution' }).locator('pre').waitFor();
  assert.match(await page.locator('.cp-panel', { hasText: 'Model solution' }).innerText(), /seen\[x\] = i/, 'after solving, the model solution can be read');
  assert.deepEqual(real(problems), [], 'nothing was blocked by the policy');
  await context.close();
});

test('a loop that never ends is stopped and said so, and Python is ready again for the next run', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await runButton(page).waitFor(READY);
  await page.locator('.ce-input').fill('def two_sum(nums, target):\n    while True:\n        pass\n');
  await runButton(page).click();
  await page.locator('.cp-problem').waitFor({ timeout: 30000 });
  assert.match(await page.locator('.cp-problem').innerText(), /ran for more than \d+ seconds and was stopped/);
  await page.locator('.ce-input').fill(PROBLEM.solution);
  await runButton(page).waitFor(READY);
  await runButton(page).click();
  await page.getByText('All tests pass').waitFor(READY);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('a syntax error is reported with its line, and the line is marked in the editor', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await runButton(page).waitFor(READY);
  await page.locator('.ce-input').fill('def two_sum(nums, target)\n    return []\n');
  await runButton(page).click();
  await page.locator('.cp-problem').waitFor();
  assert.match(await page.locator('.cp-problem').innerText(), /SyntaxError.*line 1/);
  assert.equal(await page.locator('.ce-gutter .is-error').innerText(), '1');
  assert.equal(await page.locator('.ce-band').count(), 1);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('the editor indents, keeps the indentation, undoes, comments, runs on Ctrl+Enter and can be left with Esc then Tab', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await runButton(page).waitFor(READY);
  const editor = page.locator('.ce-input');
  await editor.fill('');
  await editor.click();
  await page.keyboard.type('def f(x):');
  await page.keyboard.press('Enter');
  assert.equal(await editor.inputValue(), 'def f(x):\n    ', 'Enter goes in after a colon');
  await page.keyboard.type('if x:');
  await page.keyboard.press('Enter');
  assert.equal(await editor.inputValue(), 'def f(x):\n    if x:\n        ');
  await page.keyboard.press('Backspace');
  assert.equal(await editor.inputValue(), 'def f(x):\n    if x:\n    ', 'Backspace in the indentation removes a whole step');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await editor.inputValue(), 'def f(x):\n    if x:\n');
  await page.keyboard.press('Tab');
  await page.keyboard.type('return x');
  assert.equal(await editor.inputValue(), 'def f(x):\n    if x:\n    return x');
  await page.keyboard.press('Control+/');
  assert.equal(await editor.inputValue(), 'def f(x):\n    if x:\n    # return x');
  await page.keyboard.press('Control+/');
  assert.equal(await editor.inputValue(), 'def f(x):\n    if x:\n    return x');
  assert.ok(await page.locator('.ce-hl .hljs-keyword').count() > 0, 'the code is coloured');
  const [keywordColour, textColour] = await page.evaluate(() => [getComputedStyle(document.querySelector('.ce-hl .hljs-keyword')).color, getComputedStyle(document.querySelector('.ce-hl code')).color]);
  assert.notEqual(keywordColour, textColour, 'a keyword is drawn in its own colour, not the colour of the plain text');
  const widths = await page.evaluate(() => [...document.querySelectorAll('.ce-hl [class*="hljs-"]')].map((el) => getComputedStyle(el).fontWeight + getComputedStyle(el).fontStyle));
  assert.ok(widths.every((w) => w === '400normal'), 'every coloured piece keeps the weight and slant of the text, so the caret stays under the letters');

  await page.keyboard.press('Control+Enter');
  await page.locator('.cp-problem').waitFor(); // it ran (and the code is not valid Python)
  await editor.click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('ce-input')), false, 'Esc then Tab leaves the editor');
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('a long program scrolls inside the editor, the line numbers go with it, and the caret stays in view while typing at the end', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await runButton(page).waitFor(READY);
  const editor = page.locator('.ce-input');
  await editor.fill(Array.from({ length: 90 }, (_, i) => `x${i} = ${i}`).join('\n'));
  await editor.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('y = 1');
  const view = await page.locator('.ce-scroll').evaluate((el) => ({ top: el.scrollTop, bottom: el.scrollTop + el.clientHeight, height: el.scrollHeight }));
  assert.ok(view.top > 0, 'the editor scrolled');
  assert.ok(view.bottom >= view.height - 40, 'to the line being typed');
  assert.equal(await page.locator('.ce-gutter span').count(), 90, 'one line number for each line');
  const lastNumber = await page.locator('.ce-gutter span').last().boundingBox();
  const editorBox = await page.locator('.ce-scroll').boundingBox();
  assert.ok(lastNumber.y + lastNumber.height <= editorBox.y + editorBox.height + 12, 'and the line being typed is in view with it');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'the page does not scroll sideways');
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('what is typed is kept for next time, and Reset code asks before it puts the starting code back', async () => {
  const { context, page, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await runButton(page).waitFor(READY);
  const mine = `${PROBLEM.starter}# my own note\n`;
  await page.locator('.ce-input').fill(mine);
  await new Promise((resolve) => setTimeout(resolve, 700)); // it is saved a moment after typing stops
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.ce-input').waitFor();
  assert.equal(await page.locator('.ce-input').inputValue(), mine, 'the code is there after a reload');

  await page.getByRole('button', { name: 'Reset code' }).click();
  await page.getByRole('button', { name: 'Keep my code' }).click();
  assert.equal(await page.locator('.ce-input').inputValue(), mine, 'keeping it changes nothing');
  await page.getByRole('button', { name: 'Reset code' }).click();
  await page.getByRole('button', { name: 'Yes, reset' }).click();
  assert.equal(await page.locator('.ce-input').inputValue(), PROBLEM.starter);
  assert.equal(await page.getByRole('button', { name: 'Reset code' }).isDisabled(), true, 'nothing left to reset');
  await context.close();
});

test('the solution stays hidden until the reader has tried, and then asks once more before it shows', async () => {
  const { context, page, goto } = await open(`/practice/code/${SLUG}/`);
  await goto();
  await runButton(page).waitFor(READY);
  assert.equal(await page.getByRole('tab', { name: 'Solution' }).count(), 0, 'not offered before a try');
  await runButton(page).click();
  await page.locator('.cp-test.is-fail').first().waitFor();
  await page.getByRole('tab', { name: 'Solution' }).click();
  await page.getByRole('button', { name: 'Show the solution' }).click();
  assert.ok(await page.getByText(/You can still solve it yourself/).count() > 0, 'it asks first');
  assert.equal(await page.locator('.cp-panel', { hasText: 'Model solution' }).locator('pre').count(), 0);
  await page.getByRole('button', { name: 'Show it anyway' }).click();
  await page.locator('.cp-panel', { hasText: 'Model solution' }).locator('pre').waitFor();

  await page.getByRole('tab', { name: /^Hints/ }).click();
  await page.getByRole('button', { name: 'Show hint 1 of 3' }).click();
  assert.equal(await page.locator('.cp-hint').count(), 1);
  await page.getByRole('button', { name: 'Show hint 2 of 3' }).click();
  assert.equal(await page.locator('.cp-hint').count(), 2);
  await context.close();
});

test('the Practice hub shows today\'s drill and problem, the problems as a map of topics with the reader\'s progress, and can be searched and narrowed', async () => {
  const { context, page, goto } = await open('/practice/');
  await seed(page, { [`practice/code/${SLUG}`]: 'done', 'practice/code/min-stack': 'wip' });
  await goto();
  await page.getByRole('button', { name: /^Code/ }).click();
  await page.locator('.cm-topic').first().waitFor();
  // once something is chosen the cards are folded into one line above the tabs; opening it shows today's drill and problem
  await page.locator('.pr-more > summary').click();
  assert.match(await page.locator('.hub-today').innerText(), /Today's drill[\s\S]*Problem of the day/i);
  assert.ok(await page.getByRole('button', { name: 'Start the drill' }).count() > 0);
  const total = practiceContent.code ? Object.values(practiceContent.code).filter((p) => !(p.topic || '').startsWith('lld-')).length : 0; // LLD machine-coding problems are not on the Practice map
  assert.ok(total >= 3, 'there are coding problems');
  await page.locator('.hub-progress').first().waitFor();
  assert.match(await page.locator('.hub-progress').first().innerText(), new RegExp(`1 of ${total} problems solved`));
  assert.equal(await page.locator('.cm-row.is-done').count(), 1, 'the solved one is marked');
  assert.equal(await page.locator('.cm-row.is-wip').count(), 1, 'and the one that was tried');
  assert.match(await page.locator('.hub-continue').innerText(), /Pick up where you left off\s*Min Stack/i, 'it offers to pick up where the reader left off');

  await page.getByRole('button', { name: 'Unsolved only' }).click();
  assert.equal(await page.locator('.cm-row.is-done').count(), 0, 'solved problems are left out');
  await page.getByRole('button', { name: 'Unsolved only' }).click();
  await page.getByLabel('Search the problems by name').fill('min stack');
  assert.equal(await page.locator('.cm-row').count(), 1);
  await page.getByLabel('Search the problems by name').fill('zzzz-no-such-problem');
  await page.getByText('No problem matches those filters.').waitFor();
  await page.getByLabel('Search the problems by name').fill('');
  await page.getByRole('button', { name: 'Beginner', exact: true }).click();
  assert.ok(await page.locator('.cm-row').count() > 0);
  assert.equal(await page.locator('.cm-row', { hasText: 'Min Stack' }).count(), 0, 'Min Stack is not a beginner problem');
  await page.getByRole('button', { name: 'All levels' }).click();

  await page.locator('.cm-row', { hasText: 'Min Stack' }).click();
  await page.getByRole('heading', { level: 2, name: 'Min Stack' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/practice/code/min-stack/', 'a problem has an address of its own');
  await context.close();
});

test('the daily drill is five questions, each answered and explained on the spot, and finishing it is saved as progress and earns XP', async () => {
  const { context, page, problems, goto } = await open('/practice/');
  await goto();
  await page.getByRole('button', { name: 'Start the drill' }).click();
  await page.locator('.dr-question').waitFor();
  assert.equal(new URL(page.url()).pathname, '/practice/drill/');
  const quizzes = Object.values(practiceContent.quizzes);
  let wrongOn = null;

  for (let n = 1; n <= game.drill.questions; n += 1) {
    await page.getByText(`Question ${n} of ${game.drill.questions}`).waitFor();
    const text = await page.locator('.dr-question legend').innerText();
    // A few questions are small diagrams, one box to a line, so the line breaks and runs of spaces in the source are not in the page's text.
    const flat = (s) => s.replace(/\s+/g, ' ').trim();
    // Many quizzes share a question text ("What is the interview one-liner?"), so the text alone can name the wrong quiz's question: the one drawn is the
    // one whose options are all on the page.
    const shown = flat(await page.locator('.dr-question').innerText());
    const question = quizzes.flatMap((q) => q.questions).find((q) => flat(text).startsWith(flat(q.text)) && q.options.every((o) => shown.includes(flat(o.text))));
    assert.ok(question, `the question is one of the quizzes': ${text}`);
    const deliberately = n === 2; // one answer is wrong on purpose
    const options = deliberately
      ? [question.options.find((o) => !question.answer.includes(o.id))]
      : question.options.filter((o) => question.answer.includes(o.id));
    for (const o of options) await page.locator('.dr-question label', { hasText: o.text }).first().click();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await page.locator('.pr-explain').waitFor();
    assert.match(await page.locator('.pr-explain').innerText(), deliberately ? /^Not quite\./ : /^Correct\./);
    if (deliberately) { wrongOn = question.text; assert.ok(await page.locator('.pr-option.is-miss').count() > 0, 'the wrong choice is marked'); }
    assert.ok(await page.locator('.pr-option.is-answer').count() > 0, 'and the right one is shown');
    await page.getByRole('button', { name: n === game.drill.questions ? 'Finish the drill' : 'Next question' }).click();
  }

  await page.getByText('Drill complete').waitFor();
  assert.match(await page.locator('.pr-score').innerText(), new RegExp(`${game.drill.questions - 1} of ${game.drill.questions} right`));
  assert.ok((await page.locator('.dr-review').innerText()).includes(wrongOn.slice(0, 30)), 'the one that was missed is reviewed');
  await until(async () => Object.entries(await savedMarks(page)).some(([path, status]) => path.startsWith(site.progressKeys.drill) && status === 'done'), 'a finished drill is saved as progress');
  await page.getByText(`+${game.xp.drill} XP`).first().waitFor();

  await page.getByRole('button', { name: 'More practice' }).click();
  await page.locator('.hub-quest.is-done').waitFor();
  assert.match(await page.locator('.hub-quest.is-done').innerText(), /Done today/);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('the pages a search engine or a reader without JavaScript gets: a problem has its statement and starting code but never its solution, and the drill is not indexed', async () => {
  // The browser's own requests, not Node's fetch (which can fail to reach "localhost" where only one of its two addresses is served).
  const requests = await browser.newContext();
  const get = async (path) => { const res = await requests.request.get(BASE + path); return { status: res.status(), html: await res.text() }; };
  const page = await get(`/practice/code/${SLUG}/`);
  assert.equal(page.status, 200);
  assert.match(page.html, /<title>Two Sum: Python practice problem/);
  assert.match(page.html, /<h1>Two Sum<\/h1>/);
  assert.match(page.html, /indices of the two numbers/);
  assert.ok(page.html.includes('def two_sum(nums, target):'), 'the starting code is on the page');
  assert.ok(!page.html.includes('seen[target - x]'), 'the solution is not');
  const visiblePage = page.html.split('</head>')[1];
  assert.ok(!visiblePage.includes('accepts('), 'test cases are not shown in the prerendered statement');
  assert.match(page.html, /"@type":\s*"LearningResource"/);

  const drill = await get('/practice/drill/');
  assert.equal(drill.status, 200, 'opening the drill directly works');
  assert.match(drill.html, /<meta name="robots" content="[^"]*noindex/);
  const sitemap = (await get('/sitemap.xml')).html;
  assert.ok(sitemap.includes(`/practice/code/${SLUG}/</loc>`), 'a problem is in the sitemap');
  assert.ok(!sitemap.includes('/practice/drill/'), 'the drill is not');
  assert.match((await get('/practice/')).html, new RegExp(`href="/practice/code/${SLUG}/"`), 'and the list of practice links to it');
  await requests.close();
});

/** The first written lesson with a Python example that `matches` (given its code), found in the content: { file, code }. */
function aLessonWith(matches) {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name === 'README.md' ? [path.join(dir, e.name)] : []));
  for (const curriculum of fs.readdirSync(CONTENT_ROOT, { withFileTypes: true }).filter((e) => e.isDirectory() && ['backend', 'learn', 'genai', 'lld', 'system-design'].includes(e.name))) {
    for (const file of walk(path.join(CONTENT_ROOT, curriculum.name))) {
      const text = fs.readFileSync(file, 'utf8');
      if (text.slice(0, 600).includes('has not been written yet')) continue;
      for (const [, code] of text.matchAll(/```(?:python|py)\n([\s\S]*?)```/g)) if (matches(code)) return { file: path.relative(CONTENT_ROOT, file).split(path.sep).join('/'), code };
    }
  }
  throw new Error('no lesson has such an example');
}

test('a Python example in a lesson can be run on the spot and edited, and one that needs a package has no Run button', async () => {
  const runnable = aLessonWith((code) => isRunnable('python', code) && /\bprint\(/.test(code) && code.split('\n').length <= 12 && !/sleep|input\(/.test(code));
  const needs = aLessonWith((code) => importedModules(code).has('fastapi'));
  const { context, page, problems, goto } = await open(moduleUrl(runnable.file));
  await goto();
  const block = page.locator('.codeblock', { has: page.locator('.cb-run') }).filter({ hasText: runnable.code.trim().split('\n')[0].trim() }).first();
  await block.waitFor();
  await block.locator('.cb-run').click();
  await block.locator('.cb-out .cb-out-pre').waitFor({ timeout: 90000 });
  assert.notEqual((await block.locator('.cb-out-pre').innerText()).trim(), '', 'what the example printed is under it');
  assert.equal(await block.locator('.cb-out').getAttribute('role'), 'region');

  await block.locator('.cb-edit').click();
  await block.locator('pre > code[contenteditable]').waitFor(); // the button's code is loaded the first time it is pressed, so the page answers a moment after the click
  assert.equal(await block.locator('pre > code').evaluate((el) => el.isContentEditable), true, 'the example can be edited');
  await block.locator('pre > code').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\nprint("my own line")');
  await block.locator('.cb-run').click();
  await page.waitForFunction((el) => /my own line/.test(el.querySelector('.cb-out-pre')?.textContent || ''), await block.elementHandle(), { timeout: 30000 });
  await block.locator('.cb-reset').click();
  await block.locator('.cb-out').waitFor({ state: 'detached' }); // Reset clears what it printed
  assert.doesNotMatch(await block.locator('pre > code').innerText(), /my own line/, 'and puts the example back as it was written');
  assert.deepEqual(real(problems), []);
  await context.close();

  const other = await open(moduleUrl(needs.file));
  await other.goto();
  const withPackage = other.page.locator('.codeblock', { hasText: 'fastapi' }).first();
  // The FastAPI example can be inside a carousel that opens on another language.
  await withPackage.waitFor({ state: 'attached' });
  // the tab buttons answer only once the page's script has run, so press again until the example shows (a click too early does nothing)
  for (let attempt = 0; attempt < 20 && !(await withPackage.isVisible()); attempt++) {
    await withPackage.evaluate((block) => {
      const pane = block.closest('.tab-pane');
      if (pane) pane.closest('.tabs').querySelector('.tab-btn[data-lang="' + pane.dataset.lang + '"]').click();
    });
    await other.page.waitForTimeout(500);
  }
  await withPackage.waitFor();
  assert.equal(await withPackage.locator('.cb-run').count(), 0, 'an example that imports fastapi has no Run button');
  assert.equal(await withPackage.locator('.cb-copy').count(), 1, 'but it can be copied');
  await other.context.close();
});

/** The first SDE lecture example in JavaScript that can be run and is followed by the output it prints: { url, code, output }. */
function anSdeJavaScriptExample() {
  const root = path.join(CONTENT_ROOT, 'sde-program');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name === 'README.md' ? [path.join(dir, e.name)] : []));
  for (const file of walk(root).sort()) {
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    for (const [, code, output] of text.matchAll(/```javascript\n([\s\S]*?)```\n\n```text\n([\s\S]*?)```/g)) {
      if (!isRunnable('javascript', code) || code.split('\n').length > 30) continue;
      return { url: `/sde-program/${path.relative(root, path.dirname(file)).split(path.sep).join('/')}/`, code, output };
    }
  }
  throw new Error('no SDE lecture has such an example');
}

test('a JavaScript example in a lecture runs on the spot under the real CSP, prints what the lecture shows, and a runaway one is stopped without breaking the page', async () => {
  const example = anSdeJavaScriptExample();
  const { context, page, problems, goto } = await open(example.url);
  await goto();
  const found = page.locator('.tab-pane[data-lang="JavaScript"] .codeblock', { has: page.locator('.cb-run') }).filter({ hasText: example.code.trim().split('\n')[0].trim().replace(/\s+/g, ' ') }).first(); // the page shows the text with its runs of spaces collapsed
  await found.waitFor({ state: 'attached' });
  await found.evaluate((el) => { el.setAttribute('data-e2e', 'js-example'); el.closest('.tabs').querySelector('.tab-btn[data-lang="JavaScript"]').click(); }); // a lecture opens on its Python tab
  const block = page.locator('[data-e2e="js-example"]'); // the example changes when it is edited, so it is found by this mark from here on
  await block.locator('.cb-run').click();
  await block.locator('.cb-out .cb-out-pre').waitFor({ timeout: 60000 });
  assert.equal((await block.locator('.cb-out-pre').innerText()).trim(), example.output.trim(), 'it prints what the lecture shows under it');

  const write = async (code) => {
    await block.locator('pre > code').click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(code);
  };
  await block.locator('.cb-edit').click();
  await block.locator('pre > code[contenteditable]').waitFor();
  await write('function f() { return f() + 1 }\nf()');
  await block.locator('.cb-run').click();
  await page.waitForFunction((el) => /stack/i.test(el.querySelector('.cb-out')?.textContent || ''), await block.elementHandle(), { timeout: 30000 });
  assert.match(await block.locator('.cb-out').innerText(), /stack overflow|ran out of stack/i, 'a program that never stops calling itself ends with a message');
  await write('console.log(6 * 7)');
  await block.locator('.cb-run').click();
  await page.waitForFunction((el) => /^42\s*$/.test(el.querySelector('.cb-out-pre')?.textContent || ''), await block.elementHandle(), { timeout: 30000 });
  assert.deepEqual(real(problems.filter((p) => !/Aborted\(/.test(p))), [], 'nothing the browser or the policy objected to');
  await context.close();
});

test('a problem suggests related problems: the ones its file picks, with why, then more of its topic; a card opens its problem', async () => {
  const slug = 'base62-url-shortener';
  const own = practiceContent.code[slug];
  const picked = own.related.map((r) => (typeof r === 'string' ? r : r.slug));
  const { context, page, goto } = await open(`/practice/code/${slug}/`);
  await goto();
  await page.getByRole('heading', { level: 2, name: own.title }).waitFor();
  await page.locator('.cp-related').waitFor();
  const cards = await page.$$eval('.cp-rel', (as) => as.map((a) => ({ href: a.getAttribute('href'), why: a.querySelector('.cp-rel__why').textContent })));
  assert.deepEqual(cards.slice(0, picked.length).map((c) => c.href), picked.map((s) => `/practice/code/${s}/`), 'the picked ones first, in the file\'s order');
  assert.equal(cards[0].why, own.related[0].why, 'each with the line that says why');
  assert.ok(cards.length >= 4, 'at least four, the topic filling in');
  assert.match(await page.locator('.cp-learn').textContent(), /Learn it first/, 'the lesson behind the problem is offered (textContent: the label is set in capitals by CSS)');

  const target = practiceContent.code[picked[0]];
  await page.locator('.cp-rel').first().click();
  await page.getByRole('heading', { level: 2, name: target.title }).waitFor();
  assert.ok(page.url().endsWith(`/practice/code/${picked[0]}/`));
  await context.close();
});

test('a problem has a discussion that stays shut until it is asked for, because it can give the answer away', async () => {
  const { context, page, goto } = await open(`/practice/code/${SLUG}/`, { email: 'reader@example.com' });
  await goto();
  await page.getByRole('heading', { level: 2, name: PROBLEM.title }).waitFor();
  await page.locator('.cp-discuss__closed').waitFor();
  assert.match(await page.locator('.cp-discuss__closed').innerText(), /reading this before you have tried the problem can give the answer away/);
  assert.equal(await page.locator('.comments').count(), 0, 'no discussion is loaded or shown yet');
  assert.equal(await page.getByRole('button', { name: 'Share my solution' }).count(), 0, 'there is nothing to share before it is solved');

  await page.getByRole('button', { name: 'Open the discussion' }).click();
  await page.locator('.comments').waitFor();
  await page.getByText('No one has posted here yet').waitFor();
  assert.equal(await page.locator('.cp-discuss__closed').count(), 0);
  await context.close();
});

test('a solved problem shares its solution into the discussion as code, which is shown as code, kept, and read by others', async () => {
  const { context, page, env, goto } = await open(`/practice/code/${SLUG}/`, { email: 'reader@example.com' });
  await seed(page, { [`practice/code/${SLUG}`]: 'done' });
  await goto();
  await page.locator('.cp-solved').waitFor();
  assert.equal(await page.locator('.cp-discuss__closed').count(), 0, 'a solved problem opens its discussion');
  await page.locator('.comments').waitFor();

  assert.equal(await page.getByRole('button', { name: 'Share my solution' }).isDisabled(), true, 'the starting code is not a solution: nothing to share until the editor holds the reader’s own');
  await page.locator('.ce-input').fill(PROBLEM.solution);
  await page.getByRole('button', { name: 'Share my solution' }).click();
  const shared = `My solution:\n\`\`\`python\n${PROBLEM.solution.replace(/\n+$/, '')}\n\`\`\``;
  await until(async () => (await page.locator('.comments textarea').inputValue()) === shared, 'the code is in the box, ready to be read over and posted');
  assert.deepEqual(env.DB.raw.prepare('SELECT path FROM comments').all(), [], 'nothing is posted until the reader posts it');

  await page.locator('.comments').getByRole('button', { name: 'Post', exact: true }).click();
  await page.locator('.comment-code').waitFor();
  assert.equal(await page.locator('.comment-code').innerText(), PROBLEM.solution.replace(/\n+$/, ''), 'the code is shown as code, not as words');
  assert.equal(await page.locator('.comment .comment-words').first().innerText(), 'My solution:');
  assert.deepEqual(env.DB.raw.prepare('SELECT path, text FROM comments').all().map((r) => ({ ...r })), [{ path: `code:${SLUG}`, text: shared }]);

  // it is kept: after a reload the discussion shows it again
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.comment-code').waitFor();
  await context.close();
});

test('a SQL problem shows its tables, runs the learner\'s query on them in the page, says how the result differs, and is solved when every check passes', async () => {
  const { context, page, problems, goto } = await open(`/practice/code/${SQL_SLUG}/`);
  await goto();
  await page.getByRole('heading', { level: 2, name: SQL_PROBLEM.title }).waitFor();
  assert.match(await page.locator('.cw-strip').innerText(), /\d+ checks/, 'a SQL problem has checks, not tests');
  await page.locator('.sq-table-info', { hasText: 'products' }).waitFor(READY);
  assert.match(await page.locator('.sq-tables').innerText(), /12 rows/, 'the tables are read from the data itself, with their row counts');
  assert.equal(await page.locator('.ce-input').inputValue(), SQL_PROBLEM.starter, 'the editor starts with the starting query');
  assert.doesNotMatch(await page.locator('body').innerText(), /WHERE price < 20/, 'the solution is not on the page before it is asked for');

  await queryButton(page).waitFor(READY);
  await queryButton(page).click();
  await page.locator('.cp-problem, .cp-test.is-fail').first().waitFor();
  assert.match(await page.locator('.cp-results').innerText(), /Your query returns 4 columns \(id, name, category, price\); it should return 2 \(name, price\)/, 'the first difference is the columns');
  assert.ok(await page.locator('.sq-result .sq-table tbody tr').count() >= 12, 'the learner\'s own result is shown as a table');

  // right on the example data, wrong on other data: the second check catches it
  await page.locator('.ce-input').fill('SELECT name, price FROM products WHERE price <= 20 ORDER BY price, name');
  await queryButton(page).click();
  await page.locator('.cp-test.is-fail').first().waitFor();
  assert.equal(await page.locator('.cp-test.is-pass').count(), 1, 'it passes on the example data');
  assert.match(await page.locator('.cw-pin').innerText(), /works on the example data but not on this other data/);
  assert.equal(await page.locator('.cp-solved').count(), 0, 'not solved yet');

  await page.locator('.ce-input').fill(SQL_PROBLEM.solution);
  await queryButton(page).click();
  await page.getByText('All checks pass').waitFor();
  await page.locator('.cp-solved').waitFor();
  await until(async () => (await savedMarks(page))[`practice/code/${SQL_SLUG}`] === 'done', 'a solved SQL problem is saved as progress, like any other');
  await page.getByText(`+${game.xp.problem} XP`).first().waitFor();
  await page.getByRole('tab', { name: 'Solution' }).click();
  await page.getByRole('button', { name: 'Compare yours with the model solution' }).click();
  await page.locator('.cp-panel', { hasText: 'Model solution' }).locator('pre').waitFor();
  assert.deepEqual(real(problems), [], 'nothing was blocked by the policy');
  await context.close();
});

test('SQL that is wrong says what the engine says, a query that never stops giving rows is cut off, and one that never ends is stopped', async () => {
  const { context, page, goto } = await open(`/practice/code/${SQL_SLUG}/`);
  await goto();
  await queryButton(page).waitFor(READY);
  await page.locator('.ce-input').fill('SELECT name FORM products');
  await queryButton(page).click();
  await page.locator('.cp-problem').waitFor();
  assert.match(await page.locator('.cp-problem').innerText(), /syntax error/i, 'a mistake in the SQL is reported as it is');

  await page.locator('.ce-input').fill('DROP TABLE products');
  await queryButton(page).click();
  await page.getByText(/did not return a table/).waitFor();
  await page.locator('.ce-input').fill('SELECT name, price FROM products WHERE price < 20 ORDER BY price, name');
  await queryButton(page).click();
  await page.locator('.cp-test.is-fail, .cp-test.is-pass').first().waitFor();
  assert.ok(await page.locator('.sq-table tbody tr').count() >= 4, 'dropping a table changed nothing for the next run: every run starts from fresh tables');

  await page.locator('.ce-input').fill('WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM r) SELECT x AS name, x AS price FROM r');
  await queryButton(page).click();
  await page.getByText(/more than 2000 rows/).first().waitFor();

  await page.locator('.ce-input').fill('WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM r WHERE x < 300000000) SELECT count(*) AS name, 1 AS price FROM r');
  await queryButton(page).click();
  await page.getByText(/ran for more than \d+ seconds and was stopped/).waitFor({ timeout: 30000 });
  await page.locator('.ce-input').fill(SQL_PROBLEM.solution);
  await queryButton(page).click();
  await page.getByText('All checks pass').waitFor(READY);
  await context.close();
});
