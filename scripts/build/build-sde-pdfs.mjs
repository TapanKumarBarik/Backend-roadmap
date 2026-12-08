#!/usr/bin/env node
// Prints the study guide of every SDE Program lecture that has one (STUDY-GUIDE.md beside its README.md) into webapp/public/notes/sde-program/<track>/<lecture>.pdf,
// and puts a download note at the top of the lecture. A lecture with no guide has no PDF: its old PDF, note and manifest entry are removed. A PDF is rebuilt only
// when its guide changed since it was made (the manifest keeps a hash of what each was made from). Run it after writing or changing a guide, and commit the PDFs
// with it:
//   npm run sde:pdfs                                  every guide whose PDF is missing or older than the guide
//   npm run sde:pdfs -- --force                       every guide
//   npm run sde:pdfs -- 02-high-level-design          only the lectures whose folder contains this
// Needs a browser: screenshots.browserChannel from site.config.json (msedge), or CHROME_PATH.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { config } from '../lib/config.mjs';
import {
  writtenLectures, guidePath, guideProblems, guideFacts, pdfPathOf, pdfNote, withPdfNote, stripPdfNote, hasPdfNote, sourceHash, loadPdfManifest, manifestPath, pdfStatus, countPages
} from '../lib/sdeProgram.mjs';
import { guideHtml, guideDocument, fontFaces, FOOTER } from '../lib/sdePdf.mjs';

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));

const manifest = loadPdfManifest();
const written = writtenLectures();
const lectures = written.filter((l) => !only.length || only.some((o) => l.key.includes(o)));
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

// 1. A lecture without a guide has no PDF (and a lecture no longer written has none either).
const keep = new Set(written.filter((l) => fs.existsSync(guidePath(l.file))).map((l) => l.key));
for (const l of written) {
  if (keep.has(l.key)) continue;
  const readme = read(l.file);
  const pdf = pdfPathOf(l.key).abs;
  if (hasPdfNote(readme)) fs.writeFileSync(l.file, stripPdfNote(readme));
  if (fs.existsSync(pdf)) fs.rmSync(pdf);
  if (manifest.lectures[l.key]) console.log(`  ${l.key}: no study guide, so no PDF (removed)`);
}
for (const key of Object.keys(manifest.lectures)) if (!keep.has(key)) delete manifest.lectures[key];

// 2. Every guide must be pseudocode only.
const guides = lectures.filter((l) => keep.has(l.key)).map((l) => ({ ...l, guide: read(guidePath(l.file)), facts: guideFacts(l) }));
const bad = guides.flatMap((g) => guideProblems(g.guide).map((p) => `${g.key}/${config.sdeProgram.pdf.guideFile}: ${p}`));
if (bad.length) {
  console.error(`sde:pdfs: fix the study guides first:\n  ${bad.join('\n  ')}`);
  process.exit(1);
}
const todo = guides.filter((g) => force || pdfStatus(g, g.guide, g.facts, manifest) !== 'current');

const writeManifest = () => {
  const sorted = Object.fromEntries(Object.keys(manifest.lectures).sort().map((k) => [k, manifest.lectures[k]]));
  const out = {
    _about: 'The PDF of each SDE Program lecture that has a study guide (STUDY-GUIDE.md beside it), made by scripts/build/build-sde-pdfs.mjs (npm run sde:pdfs). source is a hash of the guide and its header (scripts/lib/sdeProgram.mjs sourceHash): when the guide changes, npm run check:sde says the PDF is older than it.',
    lectures: sorted
  };
  fs.mkdirSync(path.dirname(manifestPath()), { recursive: true });
  fs.writeFileSync(manifestPath(), `${JSON.stringify(out, null, 2)}\n`);
};

if (!todo.length) {
  writeManifest();
  console.log(`sde:pdfs: all ${guides.length} study guide PDFs are current (--force rebuilds them)`);
  process.exit(0);
}

const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: config.screenshots.browserChannel };
const browser = await chromium.launch(launchOptions);
const fonts = fontFaces();
const mermaidJs = require.resolve('mermaid/dist/mermaid.min.js');
const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const footer = `<div style="font: 7.4pt Segoe UI, Arial, sans-serif; color: #64748b; width: 100%; padding: 0 17mm; display: flex; justify-content: space-between;"><span>${escape(FOOTER)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;

try {
  for (const g of todo) {
    const { title, tagline, html } = guideHtml(g.guide, g.key);
    // The window is the width of the A4 text column (210mm less 2 x 17mm margins), so diagrams are measured against the width they will print at; anything
    // wider makes Chromium shrink every page of the PDF to fit it.
    const page = await browser.newPage({ viewport: { width: Math.floor((176 * 96) / 25.4), height: 1100 } });
    await page.emulateMedia({ media: 'print' });
    await page.setContent(guideDocument({ title, tagline, html, facts: g.facts, fonts }), { waitUntil: 'load' });
    await page.addScriptTag({ path: mermaidJs });
    const errors = await page.evaluate(async () => {
      /* global document */
      const mermaid = /** @type {any} */ (globalThis).mermaid;
      // The guide is ours and is printed offline, so its labels may hold a little HTML (a bold title over small print): securityLevel loose.
      mermaid.initialize({
        startOnLoad: false, theme: 'base', securityLevel: 'loose', fontFamily: 'Inter, sans-serif',
        flowchart: { htmlLabels: true, curve: 'basis', padding: 12 },
        sequence: { mirrorActors: false, actorMargin: 40 },
        themeVariables: {
          fontFamily: 'Inter, sans-serif', fontSize: '15px', primaryColor: '#eaf1fd', primaryBorderColor: '#4a78d6', primaryTextColor: '#1e293b',
          secondaryColor: '#fdf1e7', tertiaryColor: '#f1edfc', lineColor: '#64748b', textColor: '#334155',
          actorBkg: '#eaf1fd', actorBorder: '#4a78d6', actorTextColor: '#1e293b', actorLineColor: '#94a3b8', signalColor: '#334155', signalTextColor: '#1e293b',
          noteBkgColor: '#fff6ec', noteBorderColor: '#e0823a', noteTextColor: '#1e293b', labelBoxBkgColor: '#f1edfc', labelBoxBorderColor: '#7c5cd6',
          clusterBkg: '#fdfbf7', clusterBorder: '#e5e0d5', edgeLabelBackground: '#fdfbf7', classText: '#1e293b'
        }
      });
      // Print size: Mermaid draws text at 15px; 0.85 of that sits just under the 9.8pt body. A diagram shrinks further only to fit the column or MAX_H.
      const TEXT_SCALE = 0.85;
      const MAX_H = 520; // CSS px, about 14 cm
      const SMALLEST = 0.55; // below this a left-to-right flowchart is redrawn top-down
      const found = [];
      const nodes = [...document.querySelectorAll('pre.mermaid')];
      /** Draw `source` into `holder` (before its caption); return the scale its svg gets. */
      const draw = async (id, source, holder) => {
        const { svg } = await mermaid.render(id, source);
        const slot = holder.querySelector('.slot') || holder.insertBefore(document.createElement('div'), holder.firstChild);
        slot.className = 'slot';
        slot.innerHTML = svg;
        const el = /** @type {SVGSVGElement} */ (slot.querySelector('svg'));
        const box = el.viewBox.baseVal;
        const maxW = holder.clientWidth - 26; // inside the padding and border
        const scale = Math.min(TEXT_SCALE, maxW / box.width, MAX_H / box.height);
        el.removeAttribute('style');
        el.setAttribute('width', String(Math.round(box.width * scale)));
        el.setAttribute('height', String(Math.round(box.height * scale)));
        return scale;
      };
      for (let i = 0; i < nodes.length; i++) {
        const source = nodes[i].textContent || '';
        const holder = /** @type {HTMLElement} */ (nodes[i].parentElement);
        nodes[i].remove();
        try {
          const scale = await draw(`diagram-${i}`, source, holder);
          const lr = /^(\s*(?:flowchart|graph)\s+)(LR|RL)\b/m;
          if (scale < SMALLEST && lr.test(source)) {
            const down = await draw(`diagram-${i}-td`, source.replace(lr, '$1TD'), holder);
            if (down < scale) await draw(`diagram-${i}`, source, holder);
          }
        } catch (e) {
          found.push(`diagram ${i + 1}: ${String(e && e.message || e).split('\n')[0]}`);
        }
      }
      await document.fonts.ready;
      // Mermaid sizes a note over two actors to the gap between them, not to its text, so a long note spills out of its box.
      for (const rect of /** @type {NodeListOf<SVGGraphicsElement>} */ (document.querySelectorAll('figure.diagram svg rect.note'))) {
        const lines = /** @type {NodeListOf<SVGGraphicsElement>} */ (rect.parentElement?.querySelectorAll('text.noteText') ?? []);
        const box = rect.getBBox();
        for (const line of lines) {
          const t = line.getBBox();
          if (t.x < box.x - 1 || t.x + t.width > box.x + box.width + 1) {
            found.push(`the note "${line.textContent}" is wider than its box: break it with <br>, or spread it over more actors`);
          }
        }
      }
      // Something wider than the column would make Chromium shrink every page: name it.
      const column = document.documentElement.clientWidth;
      for (const el of document.body.querySelectorAll('*')) {
        const right = el.getBoundingClientRect().right;
        if (right > column + 1) {
          found.push(`${el.tagName.toLowerCase()}.${el.className || ''} is ${Math.round(right)}px wide; the column is ${column}px`);
          break;
        }
      }
      return found;
    });
    if (errors.length) throw new Error(`${g.key}: the guide does not print cleanly:\n  ${errors.join('\n  ')}`);

    const { abs, file } = pdfPathOf(g.key);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    await page.pdf({
      path: abs, format: 'A4', printBackground: true, preferCSSPageSize: true,
      displayHeaderFooter: true, headerTemplate: '<div></div>', footerTemplate: footer
    });
    await page.close();

    const bytes = fs.readFileSync(abs);
    const pages = countPages(bytes);
    manifest.lectures[g.key] = { file, source: sourceHash(g.guide, g.facts), pages, bytes: bytes.length };
    const readme = read(g.file);
    const updated = withPdfNote(readme, pdfNote(g.key, pages));
    if (updated !== readme) fs.writeFileSync(g.file, updated);
    console.log(`  ${file}: ${pages} pages, ${(bytes.length / 1024).toFixed(0)} KB`);
  }
} finally {
  await browser.close();
}

writeManifest();
console.log(`sde:pdfs: ${todo.length} PDF${todo.length === 1 ? '' : 's'} built, ${guides.length - todo.length} already current`);
