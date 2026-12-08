// A written SDE Program lecture as a printable page, for its PDF (scripts/build/build-sde-pdfs.mjs). Pure: markdown in, HTML out.
//
// On the site an example is a set of tabs, one per language; on paper there are no tabs, so each example is printed in every language, one after the other,
// and once with its output when every language prints the same thing. Answers that the site folds away are printed open. Links lead to the live site.
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import hljs from 'highlight.js/lib/common';
import { ROOT, config } from './config.mjs';
import { LANGUAGES, SDE_DIR, carouselSlides, canonicalLang, stripPdfNote } from './sdeProgram.mjs';
import { BLOCK_SPECS } from '../../webapp/src/lib/markdown/contentBlocks.js';

const SITE = config.site.url.replace(/\/$/, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;

/** Code, coloured when highlight.js knows the language. */
function highlighted(code, lang) {
  const name = canonicalLang(lang);
  return hljs.getLanguage(name) ? hljs.highlight(code, { language: name, ignoreIllegals: true }).value : esc(code);
}

/** Boxes longer than this may break across pages; shorter ones move whole to the next page. */
const KEEP_WHOLE_LINES = 45;
const boxClass = (text, extra = '') => `code${extra}${text.split('\n').length > KEEP_WHOLE_LINES ? ' long' : ''}`;
const codeBox = (label, code, lang) => `<figure class="${boxClass(code)}"><figcaption>${esc(label)}</figcaption><pre><code class="hljs">${highlighted(code, lang)}</code></pre></figure>`;
const outputBox = (label, text) => `<figure class="${boxClass(text, ' output')}"><figcaption>${esc(label)}</figcaption><pre><code>${esc(text)}</code></pre></figure>`;

/** One example in every language: each language's code, then the output once when they all print the same, or each language's output under its code. */
export function exampleHtml(slides, languages = LANGUAGES) {
  const label = (lang) => languages.find((l) => l.fence === lang)?.label || lang;
  const outputs = slides.map((s) => s.output);
  const same = outputs.every((o) => o !== null && o === outputs[0]);
  const parts = [];
  for (const s of slides) {
    parts.push(codeBox(label(s.lang), s.code, s.lang));
    if (!same && s.output !== null) parts.push(outputBox(`Output (${label(s.lang)})`, s.output));
  }
  if (same) parts.push(outputBox(slides.length > 1 ? 'Output (every language)' : 'Output', outputs[0]));
  return `<div class="example">${parts.join('')}</div>`;
}

/** A link of the lecture, as an address on the live site: a page of the content folder ("../README.md") becomes its page, "/practice/..." gets the domain. */
export function siteHref(href, key) {
  if (/^[a-z]+:/i.test(href)) return href;
  if (href.startsWith('#')) return `${SITE}/${SDE_DIR}/${key}/${href}`;
  if (href.startsWith('/')) return SITE + href;
  const [raw, hash] = href.split('#');
  let target = path.posix.normalize(path.posix.join(SDE_DIR, key, raw));
  if (/(^|\/)README\.md$/i.test(target)) target = target.replace(/README\.md$/i, '');
  else if (target.endsWith('.md')) target = `${target.slice(0, -3)}/`;
  if (!target.endsWith('/') && !/\.[a-z0-9]+$/i.test(target)) target += '/';
  return `${SITE}/${target}${hash ? `#${hash}` : ''}`;
}

/**
 * The lecture `key` ("01-introduction/02-high-level-design-the-basics") as HTML to print: { title, html }. Its PDF note is left out (a PDF that offers itself
 * is noise), and so is the closing "Next" line, whose links are for moving around the site.
 */
export function lecturePrintHtml(markdown, key, languages = LANGUAGES) {
  const held = [];
  const hold = (html) => `@@HOLD${held.push(html) - 1}@@`;
  const lines = stripPdfNote(markdown).replace(/\n## Next\n[\s\S]*$/, '\n').split('\n');
  const title = (lines.find((l) => /^#\s/.test(l)) || '# Lecture').replace(/^#\s+/, '').trim();

  // 1. Fenced blocks: carousels become examples in every language, diagrams are drawn later by mermaid in the page, the rest are code boxes.
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const open = FENCE.exec(lines[i]);
    if (!open) { out.push(lines[i]); continue; }
    const [, marks, lang] = open;
    const close = new RegExp(`^ {0,3}${marks[0] === '`' ? '`' : '~'}{${marks.length},}\\s*$`);
    let j = i + 1;
    while (j < lines.length && !close.test(lines[j])) j++;
    const body = lines.slice(i + 1, j).join('\n');
    const prefix = lines[i].match(/^ */)[0];
    if (marks.length >= 4 && lang === 'carousel') out.push(prefix + hold(exampleHtml(carouselSlides(body), languages)));
    else if (lang === 'mermaid') out.push(prefix + hold(`<div class="diagram"><pre class="mermaid">${esc(body)}</pre></div>`));
    else if (['text', 'output', ''].includes(lang)) out.push(prefix + hold(outputBox(lang === '' ? 'Text' : 'Output', body)));
    else out.push(prefix + hold(codeBox(languages.find((l) => l.fence === canonicalLang(lang))?.label || lang, body, lang)));
    i = j;
  }

  // 2. Callouts ("> [!pitfall] ..."), with the site's names for them.
  const md = [];
  for (let i = 0; i < out.length; i++) {
    const m = /^>[ \t]*\[!([A-Za-z]+)\][ \t]*(.*)$/.exec(out[i]);
    const spec = m && BLOCK_SPECS[m[1].toLowerCase()];
    if (!spec) { md.push(out[i]); continue; }
    const body = m[2].trim() ? [m[2]] : [];
    let j = i + 1;
    for (; j < out.length && /^>/.test(out[j]); j++) body.push(out[j].replace(/^>[ \t]?/, ''));
    i = j - 1;
    md.push(hold(`<aside class="callout callout-${spec.cls}"><p class="callout-h">${esc(spec.label)}</p>${marked.parse(body.join('\n').trim())}</aside>`));
  }

  // 3. Answers the site folds away, printed open.
  const text = md.join('\n').replace(/<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g, (_, summary, body) =>
    `\n<div class="answer"><p class="answer-h">${summary.replace(/<\/?strong>/g, '').trim()}</p>\n\n${body.trim()}\n\n</div>\n`);

  // 4. Markdown, then the held pieces back (they may hold one another), then links to the live site.
  let html = String(marked.parse(text, { gfm: true }));
  for (let pass = 0; pass < 5 && html.includes('@@HOLD'); pass++) {
    html = html.replace(/<p>\s*@@HOLD(\d+)@@\s*<\/p>/g, (_, n) => held[Number(n)]).replace(/@@HOLD(\d+)@@/g, (_, n) => held[Number(n)]);
  }
  html = html.replace(/<a href="([^"]*)"/g, (_, href) => `<a href="${esc(siteHref(href.replace(/&amp;/g, '&'), key))}"`);
  return { title, html };
}

/** The site's own fonts (webapp/src/styles/tokens.css), inlined so the PDF looks like the site on any machine. */
export function fontFaces(root = ROOT) {
  const css = fs.readFileSync(path.join(root, 'webapp', 'src', 'styles', 'tokens.css'), 'utf8');
  return (css.match(/@font-face\s*\{[^}]*\}/g) || []).map((rule) => rule.replace(/url\("\/fonts\/([^"]+)"\)/g, (_, file) => {
    const data = fs.readFileSync(path.join(root, 'webapp', 'public', 'fonts', file)).toString('base64');
    return `url("data:font/woff2;base64,${data}")`;
  })).join('\n');
}

/** The whole page to print: a band naming the program and the lecture's address, then the lecture. */
export function printDocument({ title, html, key, fonts = '' }) {
  const url = `${SITE}/${SDE_DIR}/${key}/`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
${fonts}
@page { size: A4; margin: 18mm 16mm 18mm 16mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 400 10pt/1.58 Inter, "Segoe UI", sans-serif; color: #111; }
.band { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-bottom: 6px; margin-bottom: 18px; border-bottom: 2px solid #111; font-size: 8pt; letter-spacing: .06em; text-transform: uppercase; color: #444; }
.band a { color: #444; text-decoration: none; text-transform: none; letter-spacing: 0; }
h1, h2, h3 { font-family: Archivo, Inter, sans-serif; color: #000; line-height: 1.2; break-after: avoid; text-wrap: balance; }
h1 { font-size: 24pt; font-weight: 800; margin: 0 0 10px; letter-spacing: -.01em; }
h2 { font-size: 15pt; font-weight: 800; margin: 22px 0 8px; padding-top: 8px; border-top: 1px solid #111; }
h3 { font-size: 11.5pt; font-weight: 700; margin: 16px 0 6px; }
p, li { margin: 0 0 7px; orphans: 3; widows: 3; }
ul, ol { margin: 0 0 9px; padding-left: 18px; }
a { color: #000; text-decoration: underline; text-underline-offset: 2px; text-decoration-color: #888; }
strong { font-weight: 650; }
code { font: 400 8.6pt/1.5 "JetBrains Mono", Consolas, monospace; background: #f1f1ef; padding: 0 3px; }
table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 8.8pt; break-inside: avoid; }
th, td { border: 1px solid #bbb; padding: 4px 7px; text-align: left; vertical-align: top; }
th { background: #f1f1ef; font-weight: 650; }
.example { margin: 8px 0 12px; }
figure.code { margin: 0 0 6px; border: 1px solid #bbb; break-inside: avoid; }
figure.code.long { break-inside: auto; }
figure.code figcaption { break-after: avoid; }
figure.code figcaption { padding: 3px 9px; font: 600 7.5pt/1.4 Inter, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #333; background: #f1f1ef; border-bottom: 1px solid #bbb; }
figure.code pre { margin: 0; padding: 8px 10px; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 8pt; line-height: 1.45; }
figure.code pre code { background: none; padding: 0; font-size: 8pt; line-height: 1.45; }
code, pre { font-variant-ligatures: none; font-feature-settings: "liga" 0, "calt" 0; }
figure.output { border-style: dashed; }
figure.output pre { background: #fafaf8; }
.hljs-keyword, .hljs-built_in, .hljs-literal { color: #7a1f6b; }
.hljs-string, .hljs-regexp { color: #1d6b2f; }
.hljs-comment { color: #6b6b6b; font-style: italic; }
.hljs-number { color: #a14d00; }
.hljs-title, .hljs-title.function_, .hljs-title.class_ { color: #10457d; font-weight: 600; }
.hljs-params, .hljs-attr, .hljs-variable, .hljs-property { color: #222; }
.hljs-meta, .hljs-decorator { color: #5b5b00; }
.diagram { margin: 8px 0 12px; padding: 8px; border: 1px solid #ddd; text-align: center; break-inside: avoid; }
.diagram svg { display: block; margin: 0 auto; max-width: 100%; height: auto; }
.callout { margin: 10px 0 12px; padding: 7px 11px; border-left: 4px solid #111; background: #f6f6f4; break-inside: avoid; }
.callout-h { margin: 0 0 3px; font: 700 7.5pt/1.4 Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; }
.callout-pitfall { border-left-color: #b3261e; }
.callout-pitfall .callout-h { color: #b3261e; }
.callout > :last-child { margin-bottom: 0; }
.answer { margin: 6px 0 12px; padding: 7px 11px; border: 1px solid #bbb; break-inside: avoid; }
.answer-h { margin: 0 0 4px; font-weight: 700; font-size: 8.5pt; letter-spacing: .04em; text-transform: uppercase; color: #333; }
.answer > :last-child { margin-bottom: 0; }
</style></head>
<body>
<div class="band"><span>Backend Roadmap · SDE Program</span><a href="${esc(url)}">${esc(url.replace(/^https?:\/\//, ''))}</a></div>
${html}
</body></html>`;
}
