#!/usr/bin/env node
// Audits the built site (dist/) the way a search engine reads it. Part of CI after the build; see scripts/lib/seoAudit.mjs for the rules.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SITE_URL } from '../lib/config.mjs';
import { auditPages, distAnswers, readBuiltPages } from '../lib/seoAudit.mjs';

const dist = path.join(ROOT, 'dist');
if (!fs.existsSync(path.join(dist, 'sitemap.xml'))) {
  console.error('check-seo-build: dist/sitemap.xml is missing; run `npm run build` first');
  process.exit(1);
}
const { pages, sitemapUrls } = readBuiltPages(dist, SITE_URL);
const { errors, warnings, counts } = auditPages(pages, sitemapUrls, { site: SITE_URL, answers: distAnswers(dist) });
for (const w of warnings) console.warn(`check-seo-build: warning: ${w}`);
if (errors.length) {
  console.error(`check-seo-build: ${errors.length} problem(s) in the built site:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`check-seo-build: ${counts.pages} pages, ${counts.indexable} indexable, ${counts.sitemap} in the sitemap; titles, descriptions, canonicals, sitemap, structured data and links OK${warnings.length ? ` (${warnings.length} warning(s))` : ''}`);
