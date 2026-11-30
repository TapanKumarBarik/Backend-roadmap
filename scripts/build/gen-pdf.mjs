#!/usr/bin/env node
// Generates publication-grade PDFs from Markdown lessons using marked, katex, mermaid, and playwright-core + Edge/Chrome.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(join(repoRoot, 'webapp/package.json'));
const { chromium } = require('playwright-core');
const { marked } = require('marked');
const katex = require('katex');

function findBrowser() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error('No Edge or Chrome executable found for PDF rendering.');
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function preprocessMarkdown(md) {
  // 1. Unwrap ````carousel blocks into labeled code blocks for print
  let out = md.replace(/````carousel\r?\n([\s\S]*?)````/g, (_, body) => {
    const slides = body.split(/<!--\s*slide\s*-->/);
    return slides
      .map((s) => {
        const m = s.match(/```([a-zA-Z0-9#+-]*)/);
        const lang = (m?.[1] || 'code').toUpperCase();
        return `\n**Implementation (${lang})**\n\n${s.trim()}\n`;
      })
      .join('\n');
  });

  // 2. Open <details> Q&As for print readability
  out = out.replace(/<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g, (_, sum, body) => {
    const cleanSum = sum.replace(/<\/?strong>/g, '').trim();
    return `\n<div class="qa-box"><div class="qa-q">${cleanSum}</div>\n\n${body.trim()}\n\n</div>\n`;
  });

  // 3. Extract code blocks & mermaid blocks before math rendering so $ inside code is untouched
  const placeholders = [];
  const hold = (html) => {
    const id = `@@HOLD_${placeholders.length}@@`;
    placeholders.push(html);
    return id;
  };

  out = out.replace(/```mermaid\r?\n([\s\S]*?)```/g, (_, code) =>
    hold(`<div class="mermaid-wrap"><pre class="mermaid">${escapeHtml(code.trim())}</pre></div>`)
  );

  out = out.replace(/```([a-zA-Z0-9#+-]*)\r?\n([\s\S]*?)```/g, (_, lang, code) =>
    hold(`<div class="code-wrap">${lang ? `<div class="code-lang">${escapeHtml(lang)}</div>` : ''}<pre><code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre></div>`)
  );

  // 4. Render display & inline KaTeX
  out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    try {
      return hold(`<div class="math-display">${katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false })}</div>`);
    } catch {
      return hold(`<pre>${escapeHtml(tex)}</pre>`);
    }
  });

  out = out.replace(/\$([^\n$]+?)\$/g, (_, tex) => {
    try {
      return hold(katex.renderToString(tex.trim(), { displayMode: false, throwOnError: false }));
    } catch {
      return `$${tex}$`;
    }
  });

  // 5. Render markdown to HTML
  let html = marked.parse(out, { gfm: true, breaks: false });

  // 6. Style [!NOTE], [!TIP], [!WARNING], [!IMPORTANT], [!key] blockquotes
  html = html.replace(/<blockquote>\s*<p>\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION|key)\]\s*([\s\S]*?)<\/blockquote>/gi, (_, kind, inner) => {
    const k = kind.toUpperCase();
    return `<div class="callout callout-${k.toLowerCase()}"><div class="callout-title">${k}</div><p>${inner}</div>`;
  });

  // 7. Restore placeholders
  html = html.replace(/@@HOLD_(\d+)@@/g, (_, idx) => placeholders[Number(idx)] || '');
  return html;
}

export async function buildPdf(browser, { outPath, title, subtitle, category, files }) {
  const katexCssPath = join(repoRoot, 'webapp/node_modules/katex/dist/katex.min.css');
  const katexCssUrl = pathToFileURL(katexCssPath).href;
  const mermaidJsPath = join(repoRoot, 'webapp/node_modules/mermaid/dist/mermaid.min.js');
  const mermaidJsUrl = pathToFileURL(mermaidJsPath).href;

  const chapters = files.map((relPath, idx) => {
    const abs = join(repoRoot, relPath);
    const md = readFileSync(abs, 'utf8');
    const h1 = md.match(/^#\s+(.+)$/m)?.[1]?.trim() || `Chapter ${idx + 1}`;
    return { title: h1, html: preprocessMarkdown(md), idx: idx + 1 };
  });

  const tocHtml = chapters.length > 1
    ? `<section class="toc-page"><h2>Table of Contents</h2><ol class="toc-list">${chapters.map((c) => `<li><span class="toc-num">${String(c.idx).padStart(2, '0')}</span><span>${escapeHtml(c.title)}</span></li>`).join('')}</ol></section>`
    : '';

  const chaptersHtml = chapters
    .map((c, i) => `<article class="chapter${i > 0 || chapters.length > 1 ? ' page-break' : ''}">${c.html}</article>`)
    .join('\n');

  const fullHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${katexCssUrl}">
<style>
  @page { size: A4; margin: 18mm 16mm 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16181c; font-size: 10.2pt; line-height: 1.55; margin: 0; }
  .cover { display: flex; flex-direction: column; justify-content: center; min-height: 245mm; padding: 24mm 14mm; border-left: 6px solid #5b21b6; page-break-after: always; }
  .cover-tag { font-size: 10pt; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #5b21b6; margin-bottom: 12px; }
  .cover h1 { font-size: 28pt; line-height: 1.15; margin: 0 0 14px; color: #0f172a; }
  .cover-sub { font-size: 13pt; color: #475569; max-width: 52ch; margin: 0 0 28px; }
  .cover-meta { font-size: 9.5pt; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 12px; }
  .toc-page { page-break-after: always; padding-top: 8mm; }
  .toc-page h2 { font-size: 18pt; border-bottom: 2px solid #5b21b6; padding-bottom: 6px; margin-bottom: 16px; }
  .toc-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
  .toc-list li { display: flex; gap: 12px; padding: 6px 10px; border-bottom: 1px solid #e2e8f0; font-size: 11pt; }
  .toc-num { font-weight: 700; color: #5b21b6; font-family: monospace; }
  .page-break { page-break-before: always; }
  h1 { font-size: 19pt; color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin: 0 0 12px; }
  h2 { font-size: 13.5pt; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin: 20px 0 8px; page-break-after: avoid; }
  h3 { font-size: 11.2pt; color: #334155; margin: 14px 0 6px; page-break-after: avoid; }
  p, li { margin: 0 0 7px; }
  ul, ol { padding-left: 18px; margin: 0 0 10px; }
  hr { border: 0; border-top: 1px solid #e2e8f0; margin: 14px 0; }
  a { color: #4338ca; text-decoration: none; }
  code { font-family: "Cascadia Code", Consolas, monospace; font-size: 8.8pt; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }
  .code-wrap { margin: 8px 0 12px; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; page-break-inside: avoid; }
  .code-lang { background: #e2e8f0; color: #334155; font-size: 7.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; padding: 3px 10px; }
  .code-wrap pre { margin: 0; padding: 9px 11px; background: #f8fafc; font-family: "Cascadia Code", Consolas, monospace; font-size: 8pt; line-height: 1.42; white-space: pre-wrap; overflow-wrap: anywhere; }
  .code-wrap pre code { background: none; padding: 0; font-size: inherit; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 14px; font-size: 8.8pt; page-break-inside: avoid; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
  thead th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
  .callout { margin: 10px 0 12px; padding: 8px 12px; border-left: 4px solid #5b21b6; background: #f5f3ff; border-radius: 0 6px 6px 0; page-break-inside: avoid; }
  .callout-warning, .callout-caution { border-left-color: #dc2626; background: #fef2f2; }
  .callout-tip { border-left-color: #059669; background: #ecfdf5; }
  .callout-title { font-size: 8pt; font-weight: 800; letter-spacing: .08em; margin-bottom: 3px; color: #334155; }
  .qa-box { margin: 8px 0; padding: 8px 11px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fafafa; page-break-inside: avoid; }
  .qa-q { font-weight: 700; font-size: 9.5pt; color: #0f172a; margin-bottom: 4px; }
  .mermaid-wrap { margin: 10px 0 14px; padding: 8px; border: 1px solid #e2e8f0; border-radius: 6px; background: #ffffff; text-align: center; page-break-inside: avoid; }
  .mermaid-wrap svg { max-width: 100%; height: auto !important; }
  .math-display { margin: 10px 0; text-align: center; page-break-inside: avoid; }
</style>
</head>
<body>
  <section class="cover">
    <div class="cover-tag">${escapeHtml(category)}</div>
    <h1>${escapeHtml(title)}</h1>
    <p class="cover-sub">${escapeHtml(subtitle)}</p>
    <div class="cover-meta">Backend Roadmap · ${chapters.length} Chapter${chapters.length > 1 ? 's' : ''} · Generated for Offline Study &amp; Interview Prep</div>
  </section>
  ${tocHtml}
  ${chaptersHtml}
  <script src="${mermaidJsUrl}"></script>
  <script>
    mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });
    window.__renderDone = (async () => {
      try { await mermaid.run({ querySelector: '.mermaid' }); } catch (e) { console.error(e); }
    })();
  </script>
</body>
</html>`;

  const absOut = join(repoRoot, outPath);
  mkdirSync(dirname(absOut), { recursive: true });
  const page = await browser.newPage();
  await page.setContent(fullHtml, { waitUntil: 'load' });
  await page.evaluate(() => globalThis.__renderDone);
  await page.pdf({
    path: absOut,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: `<div style="font-size:7.5pt;color:#64748b;width:100%;padding:0 16mm;display:flex;justify-content:space-between;"><span>${escapeHtml(title)}</span><span>Backend Roadmap</span></div>`,
    footerTemplate: `<div style="font-size:7.5pt;color:#64748b;width:100%;padding:0 16mm;display:flex;justify-content:space-between;"><span>${escapeHtml(category)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`
  });
  await page.close();
}

export async function withBrowser(fn) {
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
  try {
    return await fn(browser);
  } finally {
    await browser.close();
  }
}
