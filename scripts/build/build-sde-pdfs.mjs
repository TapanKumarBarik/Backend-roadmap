#!/usr/bin/env node
// Builds the PDF of every written SDE Program lecture into webapp/public/notes/sde-program/<track>/<lecture>.pdf, and puts a download note at the top of the
// lecture. A PDF is rebuilt only when its lecture changed since it was made (the manifest keeps a hash of what each was made from), so an unchanged lecture
// keeps the same file. Run it after writing or changing a lecture, and commit the PDFs with the lecture:
//   npm run sde:pdfs                                  every lecture whose PDF is missing or older than the lecture
//   npm run sde:pdfs -- --force                       every lecture
//   npm run sde:pdfs -- 02-high-level-design          only the lectures whose folder contains this
// Needs a browser: screenshots.browserChannel from site.config.json (msedge), or CHROME_PATH.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
import { config } from '../lib/config.mjs';
import { writtenLectures, pdfPathOf, pdfNote, withPdfNote, sourceHash, loadPdfManifest, manifestPath, pdfStatus, countPages, SDE_DIR } from '../lib/sdeProgram.mjs';
import { lecturePrintHtml, printDocument, fontFaces } from '../lib/sdePdf.mjs';

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));
const SITE = config.site.url.replace(/\/$/, '');

const manifest = loadPdfManifest();
const lectures = writtenLectures().filter((l) => !only.length || only.some((o) => l.key.includes(o)));
const todo = lectures.filter((l) => force || pdfStatus(l, fs.readFileSync(l.file, 'utf8'), manifest) !== 'current');
if (!todo.length) {
  console.log(`sde:pdfs: all ${lectures.length} lecture PDFs are current (--force rebuilds them)`);
  process.exit(0);
}

const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: config.screenshots.browserChannel };
const browser = await chromium.launch(launchOptions);
const fonts = fontFaces();
const mermaidJs = require.resolve('mermaid/dist/mermaid.min.js');
const small = 'font: 7.5pt Segoe UI, Arial, sans-serif; color: #555; width: 100%; padding: 0 16mm; display: flex; justify-content: space-between;';
const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

try {
  for (const lecture of todo) {
    const markdown = fs.readFileSync(lecture.file, 'utf8');
    const { title, html } = lecturePrintHtml(markdown, lecture.key);
    // The window is the width of the A4 text column (210mm less 2 x 16mm margins), so diagrams
    // are measured against the width they will print at; anything wider makes Chromium shrink
    // every page of the PDF to fit it.
    const page = await browser.newPage({ viewport: { width: Math.floor((178 * 96) / 25.4), height: 1100 } });
    await page.emulateMedia({ media: 'print' });
    await page.setContent(printDocument({ title, html, key: lecture.key, fonts }), { waitUntil: 'load' });
    await page.addScriptTag({ path: mermaidJs });
    const errors = await page.evaluate(async () => {
      /* global document */
      const mermaid = /** @type {any} */ (globalThis).mermaid;
      mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict', fontFamily: 'Inter, sans-serif' });
      // Print size: Mermaid draws text at 16px; 0.8 of that matches the 10pt body. A diagram
      // shrinks further only to fit the column width or MAX_H, never grows.
      const TEXT_SCALE = 0.8;
      const MAX_H = 560; // CSS px, about 15 cm: a tall diagram keeps readable text and still leaves room on its page
      const SMALLEST = 0.55; // below this a left-to-right flowchart is redrawn top-down
      const found = [];
      const nodes = [...document.querySelectorAll('pre.mermaid')];
      /** Draw `source` into `holder`; return the scale its svg gets. */
      const draw = async (id, source, holder) => {
        const { svg } = await mermaid.render(id, source);
        holder.innerHTML = svg;
        const el = /** @type {SVGSVGElement} */ (holder.querySelector('svg'));
        const box = el.viewBox.baseVal;
        const maxW = holder.clientWidth - 18; // inside the padding and border
        const scale = Math.min(TEXT_SCALE, maxW / box.width, MAX_H / box.height);
        el.removeAttribute('style');
        el.setAttribute('width', String(Math.round(box.width * scale)));
        el.setAttribute('height', String(Math.round(box.height * scale)));
        return scale;
      };
      for (let i = 0; i < nodes.length; i++) {
        const source = nodes[i].textContent || '';
        const holder = /** @type {HTMLElement} */ (nodes[i].parentElement);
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
    if (errors.length) throw new Error(`${lecture.key}: a diagram does not draw:\n  ${errors.join('\n  ')}`);

    const { abs, file } = pdfPathOf(lecture.key);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    await page.pdf({
      path: abs,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: `<div style="${small}"><span>${escape(title)}</span><span>Backend Roadmap · SDE Program</span></div>`,
      footerTemplate: `<div style="${small}"><span>${escape(`${SITE}/${SDE_DIR}/${lecture.key}/`.replace(/^https?:\/\//, ''))}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`
    });
    await page.close();

    const bytes = fs.readFileSync(abs);
    const pages = countPages(bytes);
    manifest.lectures[lecture.key] = { file, source: sourceHash(markdown), pages, bytes: bytes.length };
    const updated = withPdfNote(markdown, pdfNote(lecture.key, pages));
    if (updated !== markdown.replace(/\r\n/g, '\n')) fs.writeFileSync(lecture.file, updated);
    console.log(`  ${file}: ${pages} pages, ${(bytes.length / 1024).toFixed(0)} KB`);
  }
} finally {
  await browser.close();
}

const sorted = Object.fromEntries(Object.keys(manifest.lectures).sort().map((k) => [k, manifest.lectures[k]]));
const out = {
  _about: 'The PDF of each written SDE Program lecture, made by scripts/build/build-sde-pdfs.mjs (npm run sde:pdfs). source is a hash of the lecture it was made from (scripts/lib/sdeProgram.mjs sourceHash): when the lecture changes, npm run check:sde says the PDF is older than it.',
  lectures: sorted
};
fs.mkdirSync(path.dirname(manifestPath()), { recursive: true });
fs.writeFileSync(manifestPath(), `${JSON.stringify(out, null, 2)}\n`);
console.log(`sde:pdfs: ${todo.length} PDF${todo.length === 1 ? '' : 's'} built, ${lectures.length - todo.length} already current`);
