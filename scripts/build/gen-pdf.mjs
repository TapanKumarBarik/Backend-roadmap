#!/usr/bin/env node
// Generates publication-grade, Python-focused PDFs from Markdown lessons using marked, katex, mermaid, and playwright-core + Edge/Chrome.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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

function highlightPython(code) {
  const escaped = escapeHtml(code);
  const tokenRegex = /(#.*$)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[A-Za-z_][A-Za-z0-9_.]*)|\b(False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield|match|case)\b|\b(self|cls|super|int|str|float|bool|list|dict|set|tuple|object|type|len|range|enumerate|isinstance|issubclass|property|staticmethod|classmethod|dataclass|Protocol|ABC|abstractmethod|override|final)\b|\b(\d+(?:\.\d+)?)\b/gm;

  return escaped.replace(tokenRegex, (m, comment, str, decorator, kw, builtin, num) => {
    if (comment) return `<span class="tok-cm">${comment}</span>`;
    if (str) return `<span class="tok-st">${str}</span>`;
    if (decorator) return `<span class="tok-dc">${decorator}</span>`;
    if (kw) return `<span class="tok-kw">${kw}</span>`;
    if (builtin) return `<span class="tok-bi">${builtin}</span>`;
    if (num) return `<span class="tok-nm">${num}</span>`;
    return m;
  });
}

function pickPythonSlide(body) {
  const slides = body
    .split(/<!--\s*slide\s*-->/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (slides.length === 0) return '';
  const pySlide = slides.find((s) => /```(?:python|py)\b/i.test(s));
  return pySlide || slides[0];
}

function stripWebNavFooter(md) {
  // Remove trailing "## Further reading" / "## Next" relative-link blocks and web-only PDF download banners
  return md
    .replace(/\r?\n>\s*\[!TIP\]\r?\n>\s*\*\*PDF Study Pack \(Python Edition\):\*\*[^\n]*\r?\n/g, '\n')
    .replace(/\r?\n>\s*\[!TIP\]\r?\n>\s*\*\*CS Core Chapter PDF:\*\*[^\n]*\r?\n/g, '\n')
    .replace(/\n##\s+Next\s*\n[\s\S]*$/i, '')
    .replace(/\n##\s+Further reading\s*\n[\s\S]*$/i, '');
}

function preprocessMarkdown(md) {
  let out = stripWebNavFooter(md);

  // 1. Keep ONLY the Python slide from ````carousel blocks
  out = out.replace(/````carousel\r?\n([\s\S]*?)````/g, (_, body) => {
    const chosen = pickPythonSlide(body);
    return chosen ? `\n${chosen}\n` : '';
  });

  // Clean up multi-language headings like "in Python, C#, Go, and TypeScript" -> "in Python"
  out = out.replace(/\b(in\s+Python),\s*(?:C#|Java|Go|TypeScript|JS|Rust)[^#\n]*/gi, '$1');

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

  out = out.replace(/```([a-zA-Z0-9#+-]*)\r?\n([\s\S]*?)```/g, (_, lang, code) => {
    const normLang = (lang || '').toLowerCase();
    const trimmed = code.replace(/\n$/, '');
    const rendered = normLang === 'python' || normLang === 'py'
      ? highlightPython(trimmed)
      : escapeHtml(trimmed);
    const label = normLang === 'py' ? 'python' : lang;
    return hold(
      `<div class="code-wrap">${label ? `<div class="code-lang">${escapeHtml(label)}</div>` : ''}<pre><code>${rendered}</code></pre></div>`
    );
  });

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
  let html = String(marked.parse(out, { gfm: true, breaks: false, async: false }));

  // 6. Style [!NOTE], [!TIP], [!WARNING], [!IMPORTANT], [!CAUTION], [!KEY] blockquotes
  html = html.replace(/<blockquote>\s*<p>\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION|KEY)\]\s*([\s\S]*?)<\/blockquote>/gi, (_, kind, inner) => {
    const k = kind.toUpperCase();
    return `<div class="callout callout-${k.toLowerCase()}"><div class="callout-title">${k}</div><p>${inner}</div>`;
  });

  // 7. Restore placeholders
  html = html.replace(/@@HOLD_(\d+)@@/g, (_, idx) => placeholders[Number(idx)] || '');
  return html;
}

function extractH2s(md) {
  const cleaned = stripWebNavFooter(md);
  const matches = [...cleaned.matchAll(/^##\s+(.+)$/gm)];
  return matches.map((m) => m[1].replace(/`([^`]+)`/g, '$1').trim());
}

function estimateMinutes(texts) {
  const words = texts.join(' ').trim().split(/\s+/).length;
  return Math.max(5, Math.round(words / 180));
}

export async function buildPdf(browser, { outPath, title, subtitle, category, edition = 'Python Edition', files = [], documents = null, extraMarkdown = '', bookLayout = null }) {
  const katexCssPath = require.resolve('katex/dist/katex.min.css');
  const mermaidJsPath = require.resolve('mermaid/dist/mermaid.min.js');

  const rawMds = documents || files.map((relPath) => readFileSync(join(repoRoot, relPath), 'utf8'));
  const readMins = estimateMinutes([...rawMds, extraMarkdown]);

  const chapters = rawMds.map((md, idx) => {
    const combined = idx === rawMds.length - 1 && extraMarkdown && rawMds.length === 1
      ? `${md}\n\n${extraMarkdown}`
      : md;
    const h1 = combined.match(/^#\s+(.+)$/m)?.[1]?.trim() || `Chapter ${idx + 1}`;
    const bookChapter = bookLayout?.chapters?.[idx] || null;
    return {
      title: bookChapter?.title || h1,
      h2s: extractH2s(combined),
      html: preprocessMarkdown(bookChapter ? combined.replace(/^#\s+.+$/m, `# ${bookChapter.title}`) : combined),
      idx: idx + 1,
      bookChapter,
      id: `chapter-${String(idx + 1).padStart(2, '0')}`,
    };
  });

  if (rawMds.length > 1 && extraMarkdown) {
    const h1 = extraMarkdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || 'Master Reference & Cheat Sheet';
    chapters.push({
      title: h1,
      h2s: extractH2s(extraMarkdown),
      html: preprocessMarkdown(extraMarkdown),
      idx: chapters.length + 1
    });
  }

  const tocHtml = bookLayout
    ? `<section class="book-toc"><div class="book-section-kicker">CONTENTS</div><h2>In this book</h2>${bookLayout.parts.map((part) => {
        const partChapters = chapters.filter((chapter) => chapter.bookChapter?.partId === part.id);
        return `<section class="toc-part"><h3><a href="#part-${escapeHtml(part.id)}"><span>${escapeHtml(part.number)}</span>${escapeHtml(part.title)}</a></h3><ol>${partChapters.map((chapter) => `<li><a href="#${chapter.id}"><span>${escapeHtml(chapter.bookChapter.lectureNumber)}</span>${escapeHtml(chapter.title)}</a></li>`).join('')}</ol></section>`;
      }).join('')}</section>`
    : chapters.length > 1
    ? `<section class="toc-page"><h2>Table of Contents</h2><ol class="toc-list">${chapters
        .map((c) => `<li><span class="toc-num">${String(c.idx).padStart(2, '0')}</span><div><div class="toc-title">${escapeHtml(c.title)}</div>${c.h2s.length ? `<div class="toc-sub">${escapeHtml(c.h2s.slice(0, 6).join(' · '))}</div>` : ''}</div></li>`)
        .join('')}</ol></section>`
    : chapters[0].h2s.length > 2
      ? `<section class="outline-box"><div class="outline-title">In This Study Guide</div><ol class="outline-grid">${chapters[0].h2s
          .map((h) => `<li>${escapeHtml(h)}</li>`)
          .join('')}</ol></section>`
      : '';

  const chaptersHtml = chapters
    .map((c, i) => {
      const previousPart = chapters[i - 1]?.bookChapter?.partId;
      const part = bookLayout?.parts.find((entry) => entry.id === c.bookChapter?.partId);
      const partOpener = part && previousPart !== part.id
        ? `<section class="part-opener" id="part-${escapeHtml(part.id)}"><div class="part-number">${escapeHtml(part.number)}</div><div class="part-label">CS CORE · OPERATING SYSTEMS</div><h2>${escapeHtml(part.title)}</h2><p>${escapeHtml(part.description)}</p><div class="part-count">${part.chapterCount} lectures</div></section>`
        : '';
      const chapterLabel = c.bookChapter
        ? `<div class="chapter-kicker">${escapeHtml(part?.number || '')} &nbsp; / &nbsp; LECTURE ${escapeHtml(c.bookChapter.lectureNumber)}</div>`
        : '';
      return `${partOpener}<article id="${c.id}" class="chapter${i > 0 || chapters.length > 1 ? ' page-break' : ''}">${chapterLabel}${c.html}</article>`;
    })
    .join('\n');

  const bookFrontMatter = bookLayout
    ? `<section class="book-preface"><div class="book-section-kicker">A GUIDE TO THE COURSE</div><h2>How to use this book</h2><p>This book follows an operating system from program launch to process and thread management, through scheduling, synchronization and virtual memory, and onward to files, storage and virtualization. The final part brings those ideas together in systems interviews and a capstone.</p><p>Read the parts in order for a complete first pass. Each lecture is self-contained enough to revisit later; use the contents to return to a topic, then work through its examples and practice before moving on.</p><div class="preface-note"><strong>Course map</strong><span>8 parts · 49 lectures · ${escapeHtml(edition)} edition</span></div><p class="book-imprint">Backend Roadmap · Computer Science Core</p></section>`
    : '';

  const fullHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 17mm 15mm 17mm 15mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16181c; font-size: 9.8pt; line-height: 1.54; margin: 0; }
  body.book-edition { --book-ink: #18212b; --book-muted: #617080; --book-accent: #9a6900; --book-rule: #d9d4c8; font-family: Georgia, "Times New Roman", serif; font-size: 10.2pt; line-height: 1.62; }
  body.book-edition p { orphans: 3; widows: 3; }
  .cover { display: flex; flex-direction: column; justify-content: center; min-height: 245mm; padding: 22mm 16mm; border-left: 7px solid #5b21b6; background: linear-gradient(135deg, #faf5ff 0%, #ffffff 55%, #f8fafc 100%); page-break-after: always; }
  .cover-badges { display: flex; gap: 8px; margin-bottom: 14px; }
  .cover-tag { font-size: 9pt; font-weight: 800; letter-spacing: .11em; text-transform: uppercase; color: #5b21b6; background: #ede9fe; padding: 4px 10px; border-radius: 4px; }
  .cover-lang { font-size: 9pt; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #0f766e; background: #ccfbf1; padding: 4px 10px; border-radius: 4px; }
  .cover h1 { font-size: 27pt; line-height: 1.14; margin: 0 0 14px; color: #0f172a; border: 0; padding: 0; }
  .cover-sub { font-size: 12.5pt; color: #475569; max-width: 54ch; margin: 0 0 28px; line-height: 1.45; }
  .cover-meta { font-size: 9.2pt; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 12px; display: flex; gap: 18px; }
  .toc-page { page-break-after: always; padding-top: 6mm; }
  .toc-page h2 { font-size: 18pt; border-bottom: 2px solid #5b21b6; padding-bottom: 6px; margin-bottom: 14px; }
  .toc-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
  .toc-list li { display: flex; gap: 12px; padding: 7px 10px; border-bottom: 1px solid #e2e8f0; align-items: baseline; }
  .toc-num { font-weight: 800; color: #5b21b6; font-family: monospace; font-size: 11pt; }
  .toc-title { font-weight: 700; font-size: 10.8pt; color: #0f172a; }
  .toc-sub { font-size: 8.4pt; color: #64748b; margin-top: 2px; }
  .outline-box { margin: 0 0 16px; padding: 10px 14px; border: 1px solid #ddd6fe; background: #faf5ff; border-radius: 6px; page-break-inside: avoid; }
  .outline-title { font-size: 8.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: .08em; color: #5b21b6; margin-bottom: 6px; }
  .outline-grid { margin: 0; padding-left: 18px; columns: 2; column-gap: 18px; font-size: 8.6pt; color: #334155; }
  .outline-grid li { margin-bottom: 3px; }
  .page-break { page-break-before: always; }
  h1 { font-size: 18.5pt; color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin: 0 0 12px; }
  h2 { font-size: 13pt; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin: 18px 0 8px; page-break-after: avoid; }
  h3 { font-size: 10.8pt; color: #334155; margin: 13px 0 5px; page-break-after: avoid; }
  p, li { margin: 0 0 6.5px; }
  ul, ol { padding-left: 18px; margin: 0 0 9px; }
  hr { border: 0; border-top: 1px solid #e2e8f0; margin: 13px 0; }
  a { color: #4338ca; text-decoration: none; }
  code { font-family: "Cascadia Code", Consolas, monospace; font-size: 8.6pt; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; color: #0f172a; }
  .code-wrap { margin: 8px 0 11px; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; page-break-inside: avoid; }
  .code-lang { background: #1e293b; color: #e2e8f0; font-size: 7.2pt; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; padding: 3px 10px; }
  .code-wrap pre { margin: 0; padding: 8.5px 11px; background: #f8fafc; font-family: "Cascadia Code", Consolas, monospace; font-size: 7.9pt; line-height: 1.42; white-space: pre-wrap; overflow-wrap: anywhere; color: #0f172a; }
  .code-wrap pre code { background: none; padding: 0; font-size: inherit; }
  .tok-kw { color: #7c3aed; font-weight: 700; }
  .tok-bi { color: #0369a1; }
  .tok-st { color: #047857; }
  .tok-cm { color: #64748b; font-style: italic; }
  .tok-dc { color: #b45309; font-weight: 600; }
  .tok-nm { color: #be123c; }
  table { width: 100%; border-collapse: collapse; margin: 9px 0 13px; font-size: 8.4pt; page-break-inside: avoid; table-layout: auto; }
  th, td { border: 1px solid #cbd5e1; padding: 5.5px 7px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  thead th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
  .callout { margin: 9px 0 11px; padding: 8px 12px; border-left: 4px solid #5b21b6; background: #f5f3ff; border-radius: 0 6px 6px 0; page-break-inside: avoid; }
  .callout-warning, .callout-caution { border-left-color: #dc2626; background: #fef2f2; }
  .callout-tip { border-left-color: #059669; background: #ecfdf5; }
  .callout-important { border-left-color: #d97706; background: #fffbeb; }
  .callout-title { font-size: 7.8pt; font-weight: 800; letter-spacing: .08em; margin-bottom: 3px; color: #334155; }
  .qa-box { margin: 8px 0; padding: 8px 11px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fafafa; page-break-inside: avoid; }
  .qa-q { font-weight: 700; font-size: 9.4pt; color: #0f172a; margin-bottom: 4px; }
  .mermaid-wrap { margin: 9px 0 13px; padding: 8px; border: 1px solid #e2e8f0; border-radius: 6px; background: #ffffff; text-align: center; page-break-inside: avoid; max-width: 100%; overflow: hidden; }
  .mermaid-wrap svg { max-width: 100%; height: auto !important; }
  .math-display { margin: 9px 0; text-align: center; page-break-inside: avoid; }
  .book-edition .cover { border-left: 0; border-top: 8px solid var(--book-accent); background: linear-gradient(145deg, #f5f1e8 0%, #fffefa 72%, #eeece5 100%); padding: 28mm 19mm; }
  .book-edition .cover-tag { color: #fff; background: var(--book-ink); border-radius: 0; letter-spacing: .14em; }
  .book-edition .cover-lang { color: var(--book-accent); background: #eee6d2; border-radius: 0; }
  .book-edition .cover h1 { font-family: Georgia, "Times New Roman", serif; font-size: 39pt; letter-spacing: -.035em; max-width: 13ch; margin-top: 28mm; }
  .book-edition .cover-sub { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 13pt; max-width: 42ch; }
  .book-edition .cover-meta { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; border-color: #c8c0ae; flex-wrap: wrap; }
  .book-preface { min-height: 245mm; page-break-after: always; padding: 21mm 8mm 10mm; display: flex; flex-direction: column; justify-content: center; }
  .book-section-kicker, .part-label, .chapter-kicker { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 8pt; font-weight: 800; letter-spacing: .15em; color: var(--book-accent); }
  .book-preface h2, .book-toc > h2 { font-family: Georgia, "Times New Roman", serif; font-size: 27pt; color: var(--book-ink); border: 0; margin: 8px 0 20px; }
  .book-preface p { max-width: 62ch; font-size: 11.2pt; }
  .preface-note { display: flex; flex-direction: column; gap: 4px; border-left: 3px solid var(--book-accent); background: #f4f0e7; padding: 12px 15px; margin-top: 12px; max-width: 52ch; }
  .preface-note span { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: var(--book-muted); font-size: 9pt; }
  .book-imprint { margin-top: 26mm !important; color: var(--book-muted); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 8.5pt !important; }
  .book-toc { page-break-after: always; padding: 10mm 3mm 0; }
  .book-toc > h2 { margin-bottom: 12px; }
  .toc-part { margin: 0 0 10px; break-inside: avoid; }
  .toc-part h3 { border-bottom: 1px solid var(--book-rule); padding: 0 0 4px; margin: 0 0 4px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 10pt; }
  .toc-part h3 a { color: var(--book-ink); }
  .toc-part h3 span { color: var(--book-accent); margin-right: 9px; font-variant-numeric: tabular-nums; }
  .toc-part ol { columns: 2; column-gap: 22px; list-style: none; padding: 0; margin: 0; }
  .toc-part li { break-inside: avoid; margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 8.4pt; line-height: 1.38; }
  .toc-part li a { display: flex; gap: 7px; padding: 2px 0; color: #34404c; }
  .toc-part li span { min-width: 16px; color: var(--book-muted); font-variant-numeric: tabular-nums; }
  .part-opener { min-height: 245mm; page-break-before: always; page-break-after: always; padding: 30mm 15mm 20mm; display: flex; flex-direction: column; justify-content: center; background: #f5f1e8; border-top: 5px solid var(--book-accent); }
  .part-number { font-family: Georgia, "Times New Roman", serif; font-size: 54pt; line-height: 1; color: var(--book-accent); margin-bottom: 18px; }
  .part-opener h2 { font-family: Georgia, "Times New Roman", serif; font-size: 31pt; line-height: 1.12; color: var(--book-ink); border: 0; margin: 12px 0; max-width: 16ch; }
  .part-opener p { max-width: 45ch; font-size: 12pt; color: #45515d; }
  .part-count { margin-top: 18mm; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 9pt; font-weight: 700; color: var(--book-muted); text-transform: uppercase; letter-spacing: .1em; }
  .part-opener + .chapter { page-break-before: auto !important; }
  .book-edition .chapter { padding-top: 2mm; }
  .chapter-kicker { margin-bottom: 8px; }
  .book-edition .chapter h1 { font-family: Georgia, "Times New Roman", serif; font-size: 25pt; line-height: 1.14; border-bottom: 1px solid var(--book-rule); padding-bottom: 11px; margin-bottom: 16px; }
  .book-edition h2 { font-family: Georgia, "Times New Roman", serif; }
</style>
</head>
<body class="${bookLayout ? 'book-edition' : ''}">
  <section class="cover">
    <div class="cover-badges">
      <span class="cover-tag">${escapeHtml(category)}</span>
      <span class="cover-lang">${escapeHtml(edition)}</span>
    </div>
    <h1>${escapeHtml(title)}</h1>
    <p class="cover-sub">${escapeHtml(subtitle)}</p>
    <div class="cover-meta">
      ${bookLayout
        ? `<span>Backend Roadmap</span><span>·</span><span>${bookLayout.parts.length} Parts</span><span>·</span><span>${chapters.length} Lectures</span><span>·</span><span>~${readMins} min read</span>`
        : `<span>Backend Roadmap</span><span>·</span><span>${chapters.length} Chapter${chapters.length > 1 ? 's' : ''}</span><span>·</span><span>~${readMins} min read</span><span>·</span><span>Offline Study &amp; Interview Pack</span>`}
    </div>
  </section>
  ${bookFrontMatter}
  ${tocHtml}
  ${chaptersHtml}
</body>
</html>`;

  const absOut = join(repoRoot, outPath);
  mkdirSync(dirname(absOut), { recursive: true });
  const page = await browser.newPage();
  await page.setContent(fullHtml, { waitUntil: 'load' });
  await page.addStyleTag({ path: katexCssPath });
  await page.addScriptTag({ path: mermaidJsPath });
  const mermaidErrors = await page.evaluate(async () => {
    /* global document */
    const mermaid = /** @type {any} */ (globalThis).mermaid;
    mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });
    const nodes = [...document.querySelectorAll('.mermaid')];
    const errors = [];
    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i];
      const code = el.textContent || '';
      try {
        const { svg } = await mermaid.render(`mmd-${i}`, code);
        el.parentElement.innerHTML = svg;
      } catch (err) {
        errors.push(`Diagram #${i + 1}: ${err?.message || String(err)}`);
      }
    }
    return errors;
  });
  if (mermaidErrors.length > 0) {
    throw new Error(`Mermaid render errors in ${outPath}:\n${mermaidErrors.join('\n')}`);
  }
  await page.pdf({
    path: absOut,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: `<div style="font-size:7.5pt;color:#64748b;width:100%;padding:0 15mm;display:flex;justify-content:space-between;"><span>${escapeHtml(title)}</span><span>Backend Roadmap · ${escapeHtml(edition)}</span></div>`,
    footerTemplate: `<div style="font-size:7.5pt;color:#64748b;width:100%;padding:0 15mm;display:flex;justify-content:space-between;"><span>${escapeHtml(category)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`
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
