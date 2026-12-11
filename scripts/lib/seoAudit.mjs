// What a search engine reads in the built site, checked as a whole: every indexable page has its own title, description and canonical, no
// two pages share a title or description, the sitemap lists exactly the indexable pages, structured data parses, and every link inside the
// pre-rendered text leads somewhere. The page-by-page rules live where the text is made (scripts/lib/describe.mjs, webapp/src/lib/seo/);
// this is the net under them, so a change that breaks one of them for a few hundred pages fails the build instead of reaching Search Console.
import fs from 'node:fs';
import path from 'node:path';

// Pages that are in dist/ but are not pages for a reader or a search result.
export const NOT_PAGES = new Set(['/404', '/app-shell']);
// Files named like a verification token (Google, Bing): a page of one line, not content.
const isVerification = (url) => /^\/(google[0-9a-f]+|BingSiteAuth)$/i.test(url);

// What a title or a description may reach before a result cuts it, with some room: the writers aim at 60 and 158 (webapp/src/lib/seo/fit.js),
// a hand-written entry may reach 70 and 160 (webapp/src/lib/siteContent/seo.js). Beyond these a page is wrong, not just long.
export const LIMITS = { titleError: 100, titleWarn: 66, descriptionError: 170, descriptionMin: 50, thinWords: 80 };

const attr = (html, re) => (html.match(re) || [])[1] ?? null;
const unescape = (text) => text && text.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** One built HTML file, reduced to what is audited. */
export function readPage(html, url) {
  const head = html.slice(0, html.indexOf('</head>') + 7);
  const body = html.slice(html.indexOf('<body'));
  const ld = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } });
  const root = body.match(/<div id="root">([\s\S]*?)<\/div>\s*<\/body>/);
  const shown = root && root[1].includes('class="prerender"') ? root[1] : body.replace(/<script[\s\S]*?<\/script>/g, '');
  const text = shown.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    url,
    title: unescape(attr(head, /<title>([^<]*)<\/title>/)),
    description: unescape(attr(head, /<meta name="description" content="([^"]*)"/)),
    canonical: attr(head, /<link rel="canonical" href="([^"]*)"/),
    robots: attr(head, /<meta name="robots" content="([^"]*)"/) || '',
    ogTitle: /<meta property="og:title"/.test(head),
    ogImage: /<meta property="og:image"/.test(head),
    h1: (shown.match(/<h1[ >]/g) || []).length,
    words: text ? text.split(' ').length : 0,
    ldInvalid: ld.some((entry) => !entry),
    links: [...new Set([...shown.matchAll(/<a\b[^>]*?href="([^"]*)"/g)].map((m) => m[1]).filter((h) => h.startsWith('/') && !h.startsWith('//')).map((h) => h.split('#')[0].split('?')[0]).filter(Boolean))]
  };
}

/**
 * @param {ReturnType<typeof readPage>[]} pages
 * @param {string[]} sitemapUrls   addresses (paths) the sitemap lists
 * @param {{ site: string, answers: (url: string) => boolean }} context   `answers`: whether something in dist/ answers a path
 * @returns {{ errors: string[], warnings: string[], counts: Record<string, number> }}
 */
export function auditPages(pages, sitemapUrls, { site, answers }) {
  const errors = [];
  const warnings = [];
  const content = pages.filter((p) => !NOT_PAGES.has(p.url) && !isVerification(p.url));
  const indexable = content.filter((p) => !p.robots.includes('noindex'));
  const byUrl = new Map(pages.map((p) => [p.url, p]));
  const listed = new Set(sitemapUrls);
  const first = (list, n = 5) => list.slice(0, n).join(', ') + (list.length > n ? `, and ${list.length - n} more` : '');
  const fail = (what, urls) => { if (urls.length) errors.push(`${urls.length} ${what}: ${first(urls)}`); };
  const warn = (what, urls) => { if (urls.length) warnings.push(`${urls.length} ${what}: ${first(urls)}`); };

  fail('indexable page(s) with no title', indexable.filter((p) => !p.title).map((p) => p.url));
  fail('indexable page(s) with no meta description', indexable.filter((p) => !p.description).map((p) => p.url));
  fail('indexable page(s) with no canonical address', indexable.filter((p) => !p.canonical).map((p) => p.url));
  fail('indexable page(s) whose canonical is another address', indexable.filter((p) => p.canonical && p.canonical !== site + p.url).map((p) => `${p.url} -> ${p.canonical}`));
  fail('indexable page(s) with no og:title', indexable.filter((p) => !p.ogTitle).map((p) => p.url));
  fail('indexable page(s) with no h1', indexable.filter((p) => p.h1 === 0).map((p) => p.url));
  fail('page(s) with structured data that does not parse', pages.filter((p) => p.ldInvalid).map((p) => p.url));

  for (const key of ['title', 'description']) {
    const seen = new Map();
    for (const p of indexable) if (p[key]) seen.set(p[key].toLowerCase(), (seen.get(p[key].toLowerCase()) || []).concat(p.url));
    const repeated = [...seen.values()].filter((urls) => urls.length > 1);
    fail(`${key}(s) shared by several indexable pages`, repeated.map((urls) => urls.join(' = ')));
  }

  fail('indexable page(s) with a title over ' + LIMITS.titleError + ' characters', indexable.filter((p) => p.title && p.title.length > LIMITS.titleError).map((p) => p.url));
  fail('indexable page(s) with a description over ' + LIMITS.descriptionError + ' characters', indexable.filter((p) => p.description && p.description.length > LIMITS.descriptionError).map((p) => p.url));
  fail('indexable page(s) with a description under ' + LIMITS.descriptionMin + ' characters', indexable.filter((p) => p.description && p.description.length < LIMITS.descriptionMin).map((p) => p.url));

  fail('address(es) in the sitemap that no page answers', sitemapUrls.filter((u) => !byUrl.has(u) && !byUrl.has(u.replace(/\/$/, '')) && !answers(u)));
  fail('address(es) in the sitemap that the page itself keeps out of search results', sitemapUrls.filter((u) => (byUrl.get(u) || byUrl.get(u.replace(/\/$/, '')) || { robots: '' }).robots.includes('noindex')));
  fail('indexable page(s) missing from the sitemap', indexable.filter((p) => !listed.has(p.url) && !listed.has(p.url.replace(/\/$/, ''))).map((p) => p.url));

  const dead = [];
  for (const p of content) for (const link of p.links) if (!answers(link)) dead.push(`${p.url} -> ${link}`);
  fail('link(s) in the pre-rendered text to an address nothing answers', dead);

  warn('indexable page(s) with a title over ' + LIMITS.titleWarn + ' characters', indexable.filter((p) => p.title && p.title.length > LIMITS.titleWarn).map((p) => p.url));
  warn('indexable page(s) with under ' + LIMITS.thinWords + ' words of text', indexable.filter((p) => p.words < LIMITS.thinWords).map((p) => p.url));
  warn('indexable page(s) with no share picture', indexable.filter((p) => !p.ogImage).map((p) => p.url));

  return { errors, warnings, counts: { pages: pages.length, indexable: indexable.length, sitemap: sitemapUrls.length } };
}

/** Every built page of a folder: dist/a/b/index.html is /a/b/, dist/privacy.html is /privacy. Folders of assets are skipped. */
export function readBuiltPages(dist, site) {
  const skip = new Set(['assets', 'fonts', 'og', 'notes', 'runner', 'node_modules']);
  const pages = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (!(dir === dist && skip.has(entry.name))) walk(file); continue; }
      if (entry.name !== 'index.html' && !(dir === dist && entry.name.endsWith('.html'))) continue;
      const rel = path.relative(dist, file).replace(/\\/g, '/');
      const url = rel === 'index.html' ? '/' : `/${rel.replace(/index\.html$/, '').replace(/\.html$/, '')}`;
      pages.push(readPage(fs.readFileSync(file, 'utf8'), url));
    }
  })(dist);
  const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
  const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1].replace(site, ''));
  return { pages, sitemapUrls };
}

/** Whether something in dist/ answers a path: a page folder, an .html file, or a file. */
export function distAnswers(dist) {
  return (url) => {
    let rel;
    try { rel = decodeURIComponent(url).replace(/^\//, ''); } catch { return false; }
    if (!rel) return true;
    const bare = rel.replace(/\/$/, '');
    // the app's own screens and the API are answered by the app shell and the functions, not by a file
    if (/^(api|__|me$|write$|admin|blog|authors)/.test(bare)) return true;
    const candidates = [path.join(dist, bare, 'index.html'), path.join(dist, `${bare}.html`), path.join(dist, bare)];
    return candidates.some((c) => fs.existsSync(c) && (fs.statSync(c).isFile()));
  };
}
