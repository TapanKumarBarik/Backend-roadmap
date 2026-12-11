import test from 'node:test';
import assert from 'node:assert/strict';
import { auditPages, readPage } from './seoAudit.mjs';

const SITE = 'https://example.org';
const html = (head, body = '<h1>Heading</h1><p>' + 'word '.repeat(100) + '</p>') =>
  `<!doctype html><html><head>${head}</head><body><div id="root"><div class="prerender">${body}</div></div></body></html>`;
const good = (url, extra = '') => readPage(html(
  `<title>Title ${url}</title><meta name="description" content="A description for ${url} that is long enough to count as one, with words."><link rel="canonical" href="${SITE}${url}"><meta property="og:title" content="t"><meta property="og:image" content="i">${extra}`
), url);
const context = { site: SITE, answers: (u) => ['/a/', '/b/'].includes(u) };
const run = (pages, sitemap) => auditPages(pages, sitemap, context);

test('a page with everything a search engine reads passes', () => {
  const { errors } = run([good('/a/'), good('/b/')], ['/a/', '/b/']);
  assert.deepEqual(errors, []);
});

test('readPage reads the title, description, canonical, robots, headings and links of a page', () => {
  const page = readPage(html('<title>A &amp; B</title><meta name="robots" content="noindex, follow"><link rel="canonical" href="x">', '<h1>One</h1><a href="/a/#top">a</a><a href="https://other.org/">x</a><a href="//cdn/y">y</a>'), '/p/');
  assert.equal(page.title, 'A & B');
  assert.equal(page.robots, 'noindex, follow');
  assert.equal(page.h1, 1);
  assert.deepEqual(page.links, ['/a/']);
});

test('a missing title, description, canonical or heading is an error, but only on a page that may be indexed', () => {
  const bare = readPage(html('<meta property="og:title" content="t">', '<p>no heading</p>'), '/a/');
  assert.equal(run([bare], ['/a/']).errors.length, 4);
  const hidden = readPage(html('<meta name="robots" content="noindex">', '<p>x</p>'), '/b/');
  assert.deepEqual(run([hidden], []).errors, []);
});

test('two pages with the same title or description are an error', () => {
  const twin = { ...good('/b/'), title: good('/a/').title };
  const { errors } = run([good('/a/'), twin], ['/a/', '/b/']);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /title\(s\) shared/);
});

test('the sitemap must list every indexable page, and only those that exist and may be indexed', () => {
  assert.match(run([good('/a/')], []).errors[0], /missing from the sitemap/);
  assert.match(run([good('/a/')], ['/a/', '/gone/']).errors[0], /no page answers/);
  const hidden = { ...good('/b/'), robots: 'noindex, follow' };
  assert.match(run([good('/a/'), hidden], ['/a/', '/b/']).errors[0], /keeps out of search results/);
});

test('a link in the pre-rendered text to an address nothing answers is an error', () => {
  const page = readPage(html(
    '<title>t</title><meta name="description" content="A description that is long enough to count as one, with enough words in it."><link rel="canonical" href="https://example.org/a/"><meta property="og:title" content="t">',
    '<h1>H</h1><a href="/nowhere/">x</a><a href="/b/">y</a>'
  ), '/a/');
  const { errors } = run([page, good('/b/')], ['/a/', '/b/']);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /\/a\/ -> \/nowhere\//);
});

test('structured data that does not parse is an error; a long title is only a warning', () => {
  const broken = readPage(html('<script type="application/ld+json">{not json}</script>'), '/a/');
  assert.ok(run([broken], ['/a/']).errors.some((e) => /does not parse/.test(e)));
  const long = { ...good('/a/'), title: 'x'.repeat(80) };
  const { errors, warnings } = run([long], ['/a/']);
  assert.deepEqual(errors, []);
  assert.match(warnings[0], /title over 66/);
});
