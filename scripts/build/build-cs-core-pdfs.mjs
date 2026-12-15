#!/usr/bin/env node
// Build printable CS Core study packs in the established SDE Program PDF style.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { config } from '../lib/config.mjs';
import { guideHtml, guideDocument, fontFaces } from '../lib/sdePdf.mjs';
import { buildCompleteOperatingSystemsPdf } from './build-cs-core-complete-pdf.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const contentRoot = path.join(root, 'content/cs-core');
const outputRoot = path.join(root, 'webapp/public/notes/cs-core');
const args = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const force = process.argv.includes('--force');
const files = [];
function scan(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) scan(full);
    else if (item.name === 'README.md' && full !== path.join(contentRoot, 'README.md')) {
      const markdown = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
      if (/^<!-- hero: /m.test(markdown)) files.push({ full, markdown });
    }
  }
}
function absoluteLinks(markdown, pageUrl) {
  return markdown.replace(/\]\(([^)]+)\)/g, (whole, href) => {
    if (/^[a-z]+:/i.test(href) || href.startsWith('#') || href.startsWith('/')) return whole;
    const url = new URL(href, pageUrl);
    url.pathname = url.pathname.replace(/README\.md$/, '');
    return `](${url.href}`;
  });
}
scan(contentRoot);
files.sort((a, b) => a.full.localeCompare(b.full));
const selected = files.filter(({ full }) => !args.length || args.some((arg) => full.includes(arg)));
if (!selected.length) {
  console.log('cs-core:pdfs: no written chapters matched.');
  process.exit(0);
}
const manifestPath = path.join(outputRoot, 'manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { chapters: {} };
manifest.chapters ||= {};
manifest.books ||= {};
const pending = [];
for (const item of selected) {
  const relative = path.relative(contentRoot, item.full).split(path.sep).join('/');
  const key = relative.replace(/\/README\.md$/, '');
  const pdf = `${key}.pdf`;
  const guideFile = item.full.replace(/README\.md$/, 'STUDY-GUIDE.md');
  let guide = fs.existsSync(guideFile) ? fs.readFileSync(guideFile, 'utf8').replace(/\r\n/g, '\n') : item.markdown;
  if (guide.startsWith('<!-- pdf: append-to-lesson -->')) {
    const supplement = guide.replace('<!-- pdf: append-to-lesson -->', '').trim();
    const cheatSheetAt = item.markdown.lastIndexOf('\n## Cheat Sheet');
    if (cheatSheetAt >= 0) {
      guide = `${item.markdown.slice(0, cheatSheetAt)}\n\n${supplement}\n\n${item.markdown.slice(cheatSheetAt + 1)}`;
    } else {
      guide = `${item.markdown}\n\n${supplement}`;
    }
  } else if (guide !== item.markdown) {
    const cheatSheetAt = item.markdown.lastIndexOf('\n## Cheat Sheet');
    if (cheatSheetAt >= 0) {
      guide = `${guide.trimEnd()}\n\n${item.markdown.slice(cheatSheetAt + 1).trimStart()}`;
    }
  }
  const source = createHash('sha256').update(`${item.markdown}\n---PDF-STUDY-GUIDE---\n${guide}`).digest('hex');
  if (!force && manifest.chapters[key]?.source === source && fs.existsSync(path.join(outputRoot, pdf))) continue;
  pending.push({ ...item, key, pdf, source, guide });
}
if (!pending.length) {
  console.log(`cs-core:pdfs: all ${selected.length} matched chapter PDFs are current.`);
} else {
const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: config.screenshots.browserChannel };
const browser = await chromium.launch(launchOptions);
const mermaidJs = require.resolve('mermaid/dist/mermaid.min.js');
const fonts = fontFaces();
const footer = `<div style="font:7.4pt Segoe UI,Arial,sans-serif;color:#64748b;width:100%;padding:0 17mm;display:flex;justify-content:space-between"><span>CS Core · Free study notes · backendroadmap.com</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
try {
  for (const chapter of pending) {
    const pageUrl = `${config.site.url.replace(/\/$/, '')}/cs-core/${chapter.key}/`;
    const { title, tagline, html } = guideHtml(absoluteLinks(chapter.guide, pageUrl), '');
    const track = chapter.markdown.match(/^\*\*Track\s+(\d+):.*?Lecture\s+(\d+)\s+of\s+(\d+)\*\*/m);    const kicker = track ? `Track ${track[1]} · Lecture ${track[2]} of ${track[3]}` : 'CS Core';
    const htmlDocument = guideDocument({
      title,
      tagline,
      html,
      brand: 'CS Core',
      facts: { kicker, url: pageUrl },
      fonts,
    });
    const page = await browser.newPage({ viewport: { width: Math.floor((176 * 96) / 25.4), height: 1100 } });
    await page.emulateMedia({ media: 'print' });
    await page.setContent(htmlDocument, { waitUntil: 'load' });
    await page.addScriptTag({ path: mermaidJs });
    const errors = await page.evaluate(async () => {
      /* global document */
      const mermaid = globalThis.mermaid;
      mermaid.initialize({
        startOnLoad: false, theme: 'base', securityLevel: 'loose', fontFamily: 'Inter, sans-serif',
        flowchart: { htmlLabels: true, curve: 'basis', padding: 12 },
        themeVariables: {
          fontFamily: 'Inter, sans-serif', fontSize: '15px', primaryColor: '#eaf1fd', primaryBorderColor: '#4a78d6', primaryTextColor: '#1e293b',
          secondaryColor: '#fdf1e7', tertiaryColor: '#f1edfc', lineColor: '#64748b', textColor: '#334155',
          actorBkg: '#eaf1fd', actorBorder: '#4a78d6', actorTextColor: '#1e293b', actorLineColor: '#94a3b8', signalColor: '#334155', signalTextColor: '#1e293b',
          clusterBkg: '#fdfbf7', clusterBorder: '#e5e0d5', edgeLabelBackground: '#fdfbf7', classText: '#1e293b'
        }
      });
      const errors = [];
      const nodes = [...document.querySelectorAll('pre.mermaid')];
      for (let index = 0; index < nodes.length; index += 1) {
        try {
          const { svg } = await mermaid.render(`cs-core-${index}`, nodes[index].textContent || '');
          nodes[index].outerHTML = svg;
        } catch (error) { errors.push(`Diagram ${index + 1}: ${error?.message || String(error)}`); }
      }
      await document.fonts.ready;
      return errors;
    });
    if (errors.length) throw new Error(`${chapter.key}: ${errors.join('; ')}`);
    const outPath = path.join(outputRoot, chapter.pdf);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    await page.pdf({ path: outPath, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<div></div>', footerTemplate: footer });
    await page.close();
    const bytes = fs.statSync(outPath).size;
    manifest.chapters[chapter.key] = { file: chapter.pdf, source: chapter.source, bytes };
    console.log(`  ${chapter.pdf}: ${(bytes / 1024).toFixed(0)} KB`);
    const note = `> [!TIP]\n> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/${chapter.pdf})`;
    const updated = chapter.markdown.replace(/^> \[!TIP\]\n> \*\*(?:PDF Study Pack \(Python Edition\)|CS Core Chapter PDF):\*\*.*$/m, note);
    if (updated !== chapter.markdown) fs.writeFileSync(chapter.full, updated);
  }
} finally {
  await browser.close();
}
}
fs.mkdirSync(outputRoot, { recursive: true });
fs.writeFileSync(manifestPath, `${JSON.stringify({ _about: 'Printable CS Core chapter PDFs and the combined operating systems study guide.', chapters: Object.fromEntries(Object.entries(manifest.chapters).sort(([a], [b]) => a.localeCompare(b))), books: manifest.books }, null, 2)}\n`);
await buildCompleteOperatingSystemsPdf({ force });
console.log(`cs-core:pdfs: built ${pending.length} chapter PDF${pending.length === 1 ? '' : 's'}.`);
