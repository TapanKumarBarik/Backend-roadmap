// The concept map (/concept-map/), the guided projects (/projects/) and the roadmap (/roadmap/): real addresses with their text in the HTML under the real Content-Security-Policy, and a map that
// answers a click, a key and an address. Every link on the three pages is followed and must answer.
//
//   npm run build && npm run preview, then  npm run test:e2e
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, config } from '../../scripts/lib/config.mjs';
import { BASE, launchBrowser, openPage } from './support.mjs';

let browser;
before(async () => { browser = await launchBrowser(); });
after(async () => { await browser.close(); });
const open = (url, options) => openPage(browser, url, { withCsp: true, ...options });
const real = (problems) => problems.filter((p) => !/Failed to load resource/.test(p));
const built = (name) => fs.readFileSync(path.join(ROOT, 'dist', name, 'index.html'), 'utf8');
const sitemap = () => fs.readFileSync(path.join(ROOT, 'dist', 'sitemap.xml'), 'utf8');

test('the three pages are real addresses: a title, a description, a canonical address, their text in the HTML, no placeholder left, and a place in the sitemap', () => {
  for (const [name, h1] of [['concept-map', 'Backend concept map'], ['projects', 'Backend projects to build'], ['roadmap', 'Roadmap']]) {
    const html = built(name);
    assert.match(html, /<title>[^<]{20,70}<\/title>/, name);
    assert.match(html, /<meta name="description" content="[^"]{80,170}">/, name);
    assert.match(html, new RegExp(`<link rel="canonical" href="${config.site.url}/${name}/">`), name);
    assert.ok(html.includes(`<h1>${h1}</h1>`), `${name}: the heading`);
    assert.doesNotMatch(html, /%BLOCK_|%SITE_|%DEVELOPER_|noindex/, `${name}: no placeholder left, and it may be indexed`);
    assert.ok(sitemap().includes(`${config.site.url}/${name}/</loc>`), `${name} is in the sitemap`);
  }
  assert.equal((built('concept-map').match(/<article class="cm-item"/g) || []).length, 47, 'every concept is in the page as text');
  assert.equal((built('projects').match(/<section class="pj"/g) || []).length, 4);
  assert.match(built('concept-map'), /"@type":"DefinedTermSet"/);
  assert.match(built('projects'), /"@type":"HowTo"/);
});

test('the map draws every concept and every connection, and a click keeps a concept\'s connections clear and fills the panel', async () => {
  const { context, page, problems, goto } = await open('/concept-map/');
  await goto();
  assert.equal(await page.locator('.cm-node').count(), 47);
  assert.equal(await page.locator('.cm-edge[data-from]').count(), 50);
  assert.equal(await page.locator('.cm-box').count(), 8);
  assert.equal(await page.locator('#cm-panel').isHidden(), true, 'nothing is picked at first');
  await page.locator('.cm-node[data-id="caching"]').click();
  assert.equal(await page.locator('#cm-panel h2').textContent(), 'Caching');
  assert.equal(await page.locator('.cm-edge.is-on').count(), 4, 'caching has four connections');
  assert.deepEqual(await page.locator('.cm-node.is-linked').evaluateAll((els) => els.map((e) => e.dataset.id).sort()), ['cache-invalidation', 'http-caching', 'performance', 'relational']);
  assert.match(await page.locator('#cm-panel').innerText(), /Repeated reads are answered from memory instead of querying the database again\./);
  assert.equal(await page.evaluate(() => location.hash), '#caching', 'the address follows the pick');
  assert.equal(await page.locator('#cm-panel a.tool-btn--primary').getAttribute('href'), '/backend/05-caching-and-performance/00-caching-fundamentals/');
  await page.locator('#cm-panel .cm-chip', { hasText: 'HTTP caching' }).click();
  assert.equal(await page.locator('#cm-panel h2').textContent(), 'HTTP caching', 'a connection in the panel picks that concept');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#cm-panel').isHidden(), true);
  assert.equal(await page.locator('.cm-edge.is-on').count(), 0);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('what to learn first is listed in order, a concept can be picked with the keyboard and by an address, and a concept with nothing before it says so', async () => {
  const { context, page, goto } = await open('/concept-map/#delivery-semantics');
  await goto();
  assert.equal(await page.locator('#cm-panel h2').textContent(), 'Delivery guarantees', 'the address picks it');
  assert.deepEqual(await page.locator('#cm-panel .cm-order .cm-chip').allInnerTexts(), ['Pub/sub', 'Kafka'], 'what delivery guarantees builds on, the most basic first');
  assert.equal(await page.locator('.cm-node.is-before').count(), 2);
  await page.locator('.cm-node[data-id="http"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#cm-panel h2').textContent(), 'HTTP');
  assert.match(await page.locator('#cm-panel').innerText(), /It builds on nothing else on the map: a good place to start\./);
  await context.close();
});

test('on a phone the page shows the list in words, with every concept and its lesson, and does not scroll sideways', async () => {
  const { context, page, goto } = await open('/concept-map/', { width: 390, height: 844 });
  await goto();
  assert.equal(await page.locator('.cm-stage').isHidden(), true, 'the picture is too small to read on a phone');
  assert.equal(await page.locator('.cm-item').first().isVisible(), true);
  assert.equal(await page.locator('.cm-item .cm-lesson a').count(), 47);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true);
  await context.close();
});

test('every link on the three pages leads to a page that answers', async () => {
  const { context } = await open('/');
  const seen = new Set();
  for (const name of ['concept-map', 'projects', 'roadmap']) {
    for (const m of built(name).matchAll(/<a [^>]*href="([^"#][^"]*)"/g)) {
      const href = m[1].replace(/&amp;/g, '&');
      if (/^(https?:|mailto:)/.test(href) || seen.has(href)) continue;
      seen.add(href);
      const response = await context.request.get(BASE + href);
      assert.equal(response.status(), 200, `${name} links to ${href}`);
    }
  }
  assert.ok(seen.size > 60, `${seen.size} different links were followed`);
  await context.close();
});

test('the projects page shows an architecture for each project and its diagram in words, and fits a phone by scrolling the picture, not the page', async () => {
  const { context, page, problems, goto } = await open('/projects/', { width: 390, height: 844 });
  await goto();
  assert.equal(await page.locator('.pj').count(), 4);
  assert.equal(await page.locator('.pj-figure svg.ad').count(), 4);
  assert.equal(await page.locator('.pj-steps li').count(), 30);
  assert.equal(await page.locator('.pj-checks li').count(), 20, 'five checks for each project');
  await page.locator('.pj').first().locator('.pj-words summary').click();
  assert.match(await page.locator('.pj').first().locator('.pj-words').innerText(), /API servers talks to Redis \(look up\)\./);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('the roadmap says Live or Not started in words on every item, and counts what is live', async () => {
  const { context, page, problems, goto } = await open('/roadmap/', { width: 390, height: 844 });
  await goto();
  assert.equal(await page.locator('.rm-item').count(), 21);
  assert.equal(await page.locator('.rm-item[data-status="live"] .rm-status').filter({ hasText: /^Live$/ }).count(), 15);
  assert.equal(await page.locator('.rm-item[data-status="planned"] .rm-status').filter({ hasText: /^Not started$/ }).count(), 6);
  assert.match(await page.locator('.rm-total').innerText(), /15 of 21 items are live/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true);
  assert.deepEqual(real(problems), []);
  await context.close();
});
