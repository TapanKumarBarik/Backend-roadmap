// One look for the whole site: the pages that are not screens of the app (the labs, the tracker, /about/, the concept map...) draw the app's
// frame, the same top bar and the same left rail, and the top bar's Search, Today and Daily Incident open those dialogs in the app.
//
//   npm run build && npm run preview, then  npm run test:e2e
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER_EMAIL, answerApiInProcess, launchBrowser, openPage } from './support.mjs';

let browser;
before(async () => { browser = await launchBrowser(); });
after(async () => { await browser.close(); });
const real = (problems) => problems.filter((p) => !/Failed to load resource/.test(p));
const texts = (page, selector) => page.locator(selector).allTextContents().then((all) => all.map((t) => t.trim()));

test('on a wide screen a lab shows the app\'s top bar and the app\'s rail, place for place', async () => {
  const app = await openPage(browser, '/#__explore', { width: 1500, height: 800 });
  await app.goto();
  await app.page.locator('#destRail .dest-btn').first().waitFor();
  const appRail = await texts(app.page, '#destRail .dest-label');
  const appMain = await texts(app.page, '#mainNav a');
  const appBrand = (await app.page.locator('#topbar .brand').textContent()).trim();
  await app.context.close();

  const { context, page, problems, goto } = await openPage(browser, '/tools/subnet/', { width: 1500, height: 800 });
  await goto();
  assert.equal(await page.locator('#siteTop').isVisible(), true, 'the top bar is there');
  assert.equal((await page.locator('#siteTop .site-top__brand').textContent()).trim(), appBrand, 'the brand');
  assert.deepEqual(await texts(page, '#siteMain a'), appMain, 'the five main places');
  assert.deepEqual(await texts(page, '#siteRail .site-rail__label'), appRail, 'the rail: the same places in the same order');
  const bar = await page.locator('#siteTop').boundingBox();
  const heading = await page.locator('h1').boundingBox();
  assert.equal(Math.round(bar.height), 52, 'the same height as the app\'s top bar');
  assert.ok(heading.y >= bar.height, 'the page\'s heading starts below the top bar');
  assert.equal(await page.locator('#siteRail .site-rail__btn.on .site-rail__label').textContent(), 'Labs', 'the lab is marked as the place you are');
  assert.equal(await page.locator('.tool-top .tool-brand, .tool-top .tool-back').first().isVisible().catch(() => false), false, 'the page\'s own brand and Back button are gone: the frame has them');
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('on a narrower screen the main places move into the rail, as in the app', async () => {
  const { context, page, goto } = await openPage(browser, '/roadmap/', { width: 1100, height: 800 });
  await goto();
  assert.equal(await page.locator('#siteMain').isVisible(), false, 'no room for the five links in the top bar');
  assert.deepEqual(await texts(page, '#siteRail .site-rail__label'), ['Learn', 'Roadmaps', 'Explore', 'Videos', 'Practice', 'Interview', 'Resources', 'Prep tracker', 'Labs', 'Packs', 'Blogs', 'Community', 'My Learning']);
  await context.close();
});

test('signed in as the admin, the rail also has Saved, Workspace and Admin', async () => {
  const { context, page, goto } = await openPage(browser, '/tools/', { width: 1500, height: 800 });
  await answerApiInProcess(context, { email: OWNER_EMAIL });
  await goto();
  await page.locator('#siteRail .site-rail__label', { hasText: 'Admin' }).waitFor();
  assert.deepEqual(await texts(page, '#siteRail .site-rail__label'), ['Explore', 'Videos', 'Interview', 'Resources', 'Prep tracker', 'Labs', 'Packs', 'Blogs', 'Saved', 'Workspace', 'Admin']);
  assert.equal(await page.locator('#siteTop .site-top__signin').count(), 0, 'no Sign in button once signed in');
  assert.equal(await page.locator('#siteTop .site-top__avatar').count(), 1, 'the avatar instead');
  await context.close();
});

test('Search, Today and Daily Incident in the top bar open that dialog in the app, and leave a clean address', async () => {
  for (const [selector, dialog] of [['.site-top__search', '#palInput'], ['.site-top__btn--today', '[role="dialog"]'], ['.site-top__btn--incident', '[role="dialog"]']]) {
    const { context, page, problems, goto } = await openPage(browser, '/about/', { width: 1500, height: 800 });
    await answerApiInProcess(context, { email: null });
    await goto();
    await page.locator(selector).first().click();
    await page.locator(dialog).first().waitFor({ state: 'visible', timeout: 15000 });
    const url = new URL(page.url());
    assert.equal(url.pathname, '/', `${selector} opens the app`);
    assert.equal(url.search, '', `${selector}: the ?open link is not left in the address`);
    assert.deepEqual(real(problems), [], selector);
    await context.close();
  }
});

test('Ctrl K on a page that is not the app opens the search in the app', async () => {
  const { context, page, goto } = await openPage(browser, '/tracker/', { width: 1500, height: 800 });
  await goto();
  await page.keyboard.press('Control+k');
  await page.locator('#palInput').waitFor({ state: 'visible', timeout: 15000 });
  await context.close();
});

test('on a phone the rail is the bottom bar with a More sheet, and nothing is hidden under the top bar', async () => {
  const { context, page, goto } = await openPage(browser, '/roadmap/', { width: 390, height: 800 });
  await goto();
  assert.deepEqual(await texts(page, '#siteRail .site-rail__label'), ['Learn', 'Roadmaps', 'Practice', 'Labs', 'More']);
  const rail = await page.locator('#siteRail').boundingBox();
  assert.ok(rail.y > 700, 'the bar is at the bottom of the screen');
  assert.equal(await page.locator('#siteMore').isVisible(), false);
  await page.locator('#siteRail button', { hasText: 'More' }).click();
  assert.equal(await page.locator('#siteMore').isVisible(), true, 'the sheet opens');
  assert.ok((await texts(page, '#siteMore .site-rail__label')).includes('Resources'), 'it lists what did not fit');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#siteMore').isVisible(), false, 'Escape closes it');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, 'no sideways scrolling');
  await context.close();
});

test('the theme button in the top bar changes the theme and the reader\'s choice is kept', async () => {
  const { context, page, goto } = await openPage(browser, '/about/', { width: 1500, height: 800 });
  await goto();
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.locator('#siteTop .site-top__icon').click();
  const after = await page.evaluate(() => document.documentElement.dataset.theme);
  assert.notEqual(after, before);
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), after, 'still the same after a reload');
  await context.close();
});
