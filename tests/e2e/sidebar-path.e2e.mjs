// The sidebar follows the reader. With a learning path picked it shows the path ("My path"); a lesson that is NOT on the path, opened from Explore, a search or a link,
// is shown in the library around it, because the path's own tree would not show where the reader is (a reader who picked a backend path, opened the first Linux lesson
// and saw only backend tracks, no sign of Linux, called it a bug). Pressing "My path" on such a lesson is a choice, and is kept, with a note. Runs against the built
// site (npm run preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { config, CONTENT_ROOT } from '../../scripts/lib/config.mjs';
import { answerApiInProcess, launchBrowser, openPage } from './support.mjs';

let browser;
test.before(async () => { browser = await launchBrowser(); });
test.after(async () => { await browser.close(); });

const paths = JSON.parse(fs.readFileSync(path.join(CONTENT_ROOT, 'paths.json'), 'utf8'));
const PICKED = paths.paths.find((p) => p.id === 'production-core');
const ON_PATH_TRACK = PICKED.steps[0]; // e.g. backend/01-request-response-fundamentals
const OFF_PATH = '/learn/01-linux/00-setup-wsl2/';

/** The first lesson of the picked path's first track, as an address. */
function aLessonOnThePath() {
  const folder = path.join(CONTENT_ROOT, ON_PATH_TRACK);
  const lesson = fs.readdirSync(folder, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()[0];
  return `/${ON_PATH_TRACK}/${lesson}/`;
}

async function open(url, picked = PICKED) {
  const { context, page, goto } = await openPage(browser, url);
  await context.addInitScript(([key, id]) => { try { localStorage.setItem(key, id); } catch { /* blocked */ } }, [config.storage.activePath, picked.id]);
  await answerApiInProcess(context, { email: null });
  await goto();
  await page.locator('#filterRow .chip.on').waitFor();
  return { context, page };
}
const chosen = (page) => page.locator('#filterRow .chip.on').innerText();

test('the lesson used here is not on the picked path, and the one on it is', () => {
  assert.ok(!PICKED.steps.some((s) => OFF_PATH.includes(s)), `${OFF_PATH} must not be on the path ${PICKED.id}, or this test shows nothing`);
  assert.ok(ON_PATH_TRACK && fs.existsSync(path.join(CONTENT_ROOT, ON_PATH_TRACK)));
});

test('a lesson that is not on the picked path opens with the library around it: the area, the track and the lesson are in the sidebar', async () => {
  const { context, page } = await open(OFF_PATH);
  assert.match(await chosen(page), /^All/, 'the library, not "My path"');
  assert.equal(await page.locator('.lpath-hint').count(), 0, 'no note about being off the path: the reader can see where they are');
  assert.match(await page.locator('#areaRow .chip.on').innerText(), /Linux to Cloud/, 'the area of the lesson');
  const here = page.locator('#tree [aria-current="page"]');
  await here.waitFor();
  assert.ok(await here.isVisible(), 'the lesson is a row of the tree');
  assert.match(await page.locator('h1').first().innerText(), /WSL2/);
  await context.close();
});

test('a lesson on the picked path keeps "My path"', async () => {
  const { context, page } = await open(aLessonOnThePath());
  assert.match(await chosen(page), /^My path/);
  assert.equal(await page.locator('.lpath-hint').count(), 0);
  await context.close();
});

test('pressing "My path" on a lesson outside it is kept, with the note and a way back; "Show everything" shows the library', async () => {
  const { context, page } = await open(OFF_PATH);
  await page.locator('#filterRow .chip', { hasText: 'My path' }).click();
  assert.match(await chosen(page), /^My path/, 'the reader asked for it');
  assert.match(await page.locator('.lpath-hint').innerText(), /This module is not in your path\./);
  await page.getByRole('button', { name: 'Show everything' }).click();
  assert.match(await chosen(page), /^All/);
  assert.equal(await page.locator('.lpath-hint').count(), 0);
  await context.close();
});

test('Explore shows the full SDE tree when the selected LLD path has no SDE lessons', async () => {
  const picked = paths.paths.find((p) => p.id === 'lld-interview-sprint');
  const { context, page } = await open('/#__explore', picked);
  try {
    const select = (area) => page.locator('#areaRow button[data-area="' + area + '"]').click();
    await select('lld');
    assert.match(await chosen(page), /^My path/);
    await page.locator('#tree .row:visible').first().waitFor();
    await select('sde-program');
    assert.match(await chosen(page), /^All/);
    await page.locator('#tree .row:visible', { hasText: 'Advanced DSA 3' }).first().waitFor({ timeout: 5000 });
    await select('lld');
    assert.match(await chosen(page), /^My path/);
    await page.locator('button[data-area="sde-program"]:visible').last().click();
    assert.match(await chosen(page), /^All/);
    await page.reload({ waitUntil: 'networkidle' });
    assert.match(await chosen(page), /^All/);
    assert.ok(await page.locator('#tree .row:visible').count() > 0);
    await page.locator('#filterRow .chip', { hasText: /^All/ }).click();
    await page.locator('#filterRow .chip', { hasText: 'My path' }).click();
    assert.match(await chosen(page), /^My path/);
    assert.ok(await page.locator('#tree .row:visible').count() > 0);
  } finally {
    await context.close();
  }
});
