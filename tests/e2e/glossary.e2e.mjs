// The data science glossary (/glossary/): a real address with every term in the HTML under the real Content-Security-Policy, a search box and group buttons that filter the list, and
// links that all answer.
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
const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'glossary.json'), 'utf8'));
const built = fs.readFileSync(path.join(ROOT, 'dist', 'glossary', 'index.html'), 'utf8');

test('the glossary is a real address: a title, a description, a canonical address, every term in the HTML, a DefinedTermSet, and a place in the sitemap', () => {
  assert.match(built, /<title>[^<]{20,70}<\/title>/);
  assert.match(built, /<meta name="description" content="[^"]{80,170}">/);
  assert.match(built, new RegExp(`<link rel="canonical" href="${config.site.url}/glossary/">`));
  assert.ok(built.includes('<h1>Data science glossary</h1>'));
  assert.doesNotMatch(built, /%BLOCK_|%SITE_|%DEVELOPER_|noindex/, 'no placeholder left, and it may be indexed');
  assert.equal((built.match(/<article class="gl-term"/g) || []).length, doc.terms.length, 'every term is in the page as text');
  assert.match(built, /"@type":"DefinedTermSet"/);
  assert.ok(fs.readFileSync(path.join(ROOT, 'dist', 'sitemap.xml'), 'utf8').includes(`${config.site.url}/glossary/</loc>`));
});

test('typing narrows the list, a group button shows one group, an address shows its term, and an empty search says so', async () => {
  const { context, page, problems, goto } = await open('/glossary/');
  await goto();
  const visible = () => page.locator('.gl-term:not([hidden])').count();
  assert.equal(await visible(), doc.terms.length);
  assert.equal(await page.locator('#gl-count').innerText(), `${doc.terms.length} terms`);
  await page.locator('#gl-q').fill('recall');
  const afterRecall = await visible();
  assert.ok(afterRecall >= 2 && afterRecall < 20, `recall narrows the list (${afterRecall})`);
  assert.ok((await page.locator('.gl-term:not([hidden]) h3').allInnerTexts()).includes('Recall'));
  assert.match(await page.locator('#gl-count').innerText(), /of \d+ terms$/);
  assert.equal(await page.locator('.gl-letter:not([hidden])').count() > 0, true);
  assert.equal(await page.locator('.gl-az a:not([hidden])').count(), await page.locator('.gl-letter:not([hidden])').count(), 'the strip offers exactly the letters that have a term');
  await page.locator('#gl-q').fill('zzzz-nothing');
  assert.equal(await visible(), 0);
  assert.equal(await page.locator('#gl-empty').isVisible(), true);
  assert.equal(await page.locator('.gl-az a:not([hidden])').count(), 0, 'no letter is offered when nothing matches');
  await page.locator('#gl-q').fill('');
  await page.locator('.gl-groups [data-group="eval"]').click();
  const evalCount = doc.terms.filter((t) => t.group === 'eval').length;
  assert.equal(await visible(), evalCount, 'one group');
  assert.equal(await page.locator('.gl-groups [data-group="eval"]').getAttribute('aria-pressed'), 'true');
  await page.locator('#gl-q').fill('probab');
  assert.ok((await visible()) <= evalCount, 'a group and a word together');
  await page.locator('.gl-groups [data-group="all"]').click();
  await page.locator('#gl-q').fill('');
  assert.equal(await visible(), doc.terms.length);
  assert.deepEqual(real(problems), []);
  await context.close();
});

test('an address with a term opens at that term even when a filter hid it, and the lesson link of a term opens its lesson', async () => {
  const { context, page, goto } = await open('/glossary/');
  await goto();
  await page.locator('.gl-groups [data-group="genai"]').click();
  await page.evaluate(() => { location.hash = '#t-recall'; });
  await page.waitForFunction(() => !document.getElementById('t-recall').hidden);
  assert.equal(await page.locator('#t-recall').isVisible(), true);
  const href = await page.locator('#t-recall a.gl-lesson').getAttribute('href');
  assert.match(href, /^\/ml\/01-ml-foundations-and-evaluation\/05-/);
  const response = await page.request.get(BASE + href);
  assert.equal(response.status(), 200, 'the lesson answers');
  await context.close();
});

test('every link on the page answers: the lessons, the guides, the paths', async () => {
  const links = new Set([...built.matchAll(/href="(\/[^"#]*)"/g)].map((m) => m[1]));
  const { context, page } = await open('/glossary/');
  const bad = [];
  for (const link of links) {
    const response = await page.request.get(BASE + link);
    if (response.status() >= 400) bad.push(`${link} ${response.status()}`);
  }
  assert.deepEqual(bad, []);
  assert.ok(links.size > 100, `${links.size} different addresses were followed`);
  await context.close();
});
