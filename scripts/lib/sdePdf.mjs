// A lecture's study guide (STUDY-GUIDE.md beside it) as a printable page, for its PDF (scripts/build/build-sde-pdfs.mjs). Pure: markdown in, HTML out.
//
// The guide is written for paper: it explains the lecture's ideas in depth, in pseudocode, never in a language (the lecture has the code). What it can use,
// beyond plain markdown:
//   *tagline*                      the italic line under the title
//   > [!oneline] ...               the idea in one sentence (blue)
//   > [!worked] Title              a worked example with numbers (green)
//   > [!mistakes]                  common mistakes (pink)
//   > [!model] / [!say] / [!cheat] a mental model, an answer to say out loud, the cheat sheet
//   ```pseudo                      pseudocode (dark box)
//   ```mermaid + "Figure: ..."     a diagram and its caption; flowchart nodes take :::blue, orange, purple, green, pink, grey or dark, and a node label
//                                  "Title|small print" prints the small print under the title
//   ## Key terms                   its list prints in two columns
//   ## Interview questions         each "### Question {basic|tricky|scenario}" becomes a numbered question, the paragraphs under it its answer (up to the
//                                  next question, section or box)
// Every "##" section is numbered. Links lead to the live site.
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { ROOT, config } from './config.mjs';
import { SDE_DIR } from './sdeProgram.mjs';

const SITE = config.site.url.replace(/\/$/, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;

// ------------------------------------------------------------------------------------------------------------------------------------------------ pseudocode

const PSEUDO_WORDS = new Set(['function', 'class', 'interface', 'implements', 'extends', 'if', 'else', 'for', 'each', 'in', 'while', 'return', 'and', 'or', 'not', 'is',
  'new', 'fail', 'private', 'true', 'false', 'none', 'missing', 'then', 'to', 'of', 'do', 'break', 'continue', 'repeat', 'until', 'with', 'from', 'otherwise']);

/** Pseudocode, coloured: comments (// to the end of the line), "strings", numbers and the few words pseudocode is built from. */
export function pseudoHtml(code) {
  return String(code).split('\n').map((line) => {
    const cut = line.indexOf('//');
    const body = cut >= 0 ? line.slice(0, cut) : line;
    const comment = cut >= 0 ? `<span class="ps-c">${esc(line.slice(cut))}</span>` : '';
    const coloured = body.replace(/("[^"]*")|(\b\d[\d,._]*\b)|([A-Za-z_]\w*)|([\s\S])/g, (m, str, num, word, other) => {
      if (str) return `<span class="ps-s">${esc(str)}</span>`;
      if (num) return `<span class="ps-n">${esc(num)}</span>`;
      if (word) return PSEUDO_WORDS.has(word) ? `<span class="ps-k">${word}</span>` : esc(word);
      return esc(other);
    });
    return coloured + comment;
  }).join('\n');
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ diagrams

/** The colours a diagram's boxes may take (fill, border), the same as the boxes of the page. */
export const DIAGRAM_COLOURS = {
  blue: ['#eaf1fd', '#4a78d6'], orange: ['#fdf1e7', '#e0823a'], purple: ['#f1edfc', '#7c5cd6'], green: ['#e9f6ef', '#2f9e6e'],
  pink: ['#fdeef2', '#d6466f'], grey: ['#f1f3f6', '#94a3b8'], dark: ['#1e293b', '#1e293b']
};

/** A diagram's source ready to draw: the colour classes defined (flowcharts and class diagrams), and "Title|small print" labels split in two. */
export function diagramSource(source) {
  const lines = String(source).replace(/\r\n/g, '\n').split('\n');
  const first = lines.findIndex((l) => l.trim());
  const kind = (lines[first] || '').trim().split(/\s+/)[0];
  if (['flowchart', 'graph', 'classDiagram'].includes(kind)) {
    const defs = Object.entries(DIAGRAM_COLOURS).map(([name, [fill, stroke]]) => `  classDef ${name} fill:${fill},stroke:${stroke},stroke-width:1.5px,color:${name === 'dark' ? '#ffffff' : '#1e293b'}`);
    lines.splice(first + 1, 0, ...defs);
  }
  return lines.join('\n').replace(/"([^"|\n]+)\|([^"\n]+)"/g, (_, title, small) => `"<b>${title.trim()}</b><br><span class='sub'>${small.trim()}</span>"`);
}

// ------------------------------------------------------------------------------------------------------------------------------------------------ the guide

const BOXES = {
  oneline: { cls: 'oneline', lead: 'In one line:' },
  worked: { cls: 'worked', label: 'Worked example' },
  mistakes: { cls: 'mistakes', label: 'Common mistakes' },
  model: { cls: 'model', label: 'Mental model' },
  say: { cls: 'say', label: 'Say it in 60 seconds' },
  cheat: { cls: 'cheat', label: 'Cheat sheet' },
  key: { cls: 'oneline', label: 'Key idea' }
};
const TAGS = new Set(['basic', 'tricky', 'scenario']);

/** A link of the guide, as an address on the live site: a page of the content folder ("../README.md") becomes its page, "/practice/..." gets the domain. */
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

/** The study guide of lecture `key` as HTML to print: { title, tagline, html }. */
export function guideHtml(markdown, key) {
  const held = [];
  const hold = (html) => `@@HOLD${held.push(html) - 1}@@`;
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');

  // 1. The title and the tagline under it are the page's header, not its body.
  const h1 = lines.findIndex((l) => /^#\s+\S/.test(l));
  const title = h1 >= 0 ? lines[h1].replace(/^#\s+/, '').trim() : 'Study guide';
  let tagline = '';
  let from = h1 + 1;
  while (from < lines.length && !lines[from].trim()) from++;
  const tag = /^\*([^*].*[^*])\*\s*$/.exec(lines[from] || '');
  if (tag) { tagline = tag[1].trim(); from++; }
  const body = lines.slice(Math.max(from, 0));

  // 2. Fenced blocks: pseudocode, diagrams (with the caption on the line after them), plain text.
  const out = [];
  let figure = 0;
  for (let i = 0; i < body.length; i++) {
    const open = FENCE.exec(body[i]);
    if (!open) { out.push(body[i]); continue; }
    const [, marks, lang] = open;
    const close = new RegExp(`^ {0,3}${marks[0] === '`' ? '`' : '~'}{${marks.length},}\\s*$`);
    let j = i + 1;
    while (j < body.length && !close.test(body[j])) j++;
    const code = body.slice(i + 1, j).join('\n');
    if (lang === 'mermaid') {
      let k = j + 1;
      while (k < body.length && !body[k].trim()) k++;
      const caption = /^Figure:\s*(.+)$/.exec(body[k] || '');
      const cap = caption ? `<figcaption><b>Figure ${++figure}.</b> ${marked.parseInline(caption[1].trim())}</figcaption>` : '';
      out.push(hold(`<figure class="diagram"><pre class="mermaid">${esc(diagramSource(code))}</pre>${cap}</figure>`));
      if (caption) j = k;
    } else if (lang === 'pseudo') {
      out.push(hold(`<figure class="pseudo"><figcaption>Pseudocode</figcaption><pre>${pseudoHtml(code)}</pre></figure>`));
    } else {
      out.push(hold(`<pre class="plain">${esc(code)}</pre>`));
    }
    i = j;
  }

  // 3. Boxes ("> [!worked] Title"), the interview questions and the key terms.
  const md = [];
  let section = '';
  let inQuestion = false;
  let question = 0;
  let inTerms = false;
  const endQuestion = () => { if (inQuestion) { md.push('', '</div>', ''); inQuestion = false; } };
  const endTerms = () => { if (inTerms) { md.push('', '</div>', ''); inTerms = false; } };
  for (let i = 0; i < out.length; i++) {
    const line = out[i];
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2) { endQuestion(); endTerms(); section = h2[1].trim().toLowerCase(); md.push(line); continue; }
    const h3 = /^###\s+(.+?)\s*(?:\{(\w+)\})?\s*$/.exec(line);
    if (h3 && section === 'interview questions') {
      endQuestion();
      const t = (h3[2] || '').toLowerCase();
      const pill = TAGS.has(t) ? ` <span class="tag tag-${t}">${t}</span>` : '';
      md.push('', `<div class="qa"><p class="q"><span class="qn">Q${++question}.</span> ${marked.parseInline(h3[1])}${pill}</p>`, '');
      inQuestion = true;
      continue;
    }
    if (h3) endQuestion();
    if (section === 'key terms' && !inTerms && /^[-*]\s/.test(line)) { md.push('', '<div class="terms">', ''); inTerms = true; }
    if (inTerms && line.trim() && !/^[-*]\s/.test(line) && !/^\s+\S/.test(line)) endTerms();
    const box = /^>[ \t]*\[!([A-Za-z]+)\][ \t]*(.*)$/.exec(line);
    const spec = box && BOXES[box[1].toLowerCase()];
    if (!spec) { md.push(line); continue; }
    // A box is never part of an answer: the cheat sheet after the last question stands on its own.
    endQuestion();
    endTerms();
    const text = [];
    let j = i + 1;
    for (; j < out.length && /^>/.test(out[j]); j++) text.push(out[j].replace(/^>[ \t]?/, ''));
    i = j - 1;
    // "> [!model] text" with nothing under it is all body; "> [!worked] Title" with lines under it is a title and a body.
    const head = text.some((t) => t.trim()) ? box[2].trim() : '';
    if (!head && box[2].trim()) text.unshift(box[2].trim());
    let inner;
    if (spec.lead) {
      const all = text.join('\n').trim();
      inner = String(marked.parse(all)).replace(/^<p>/, `<p><b class="lead">${spec.lead}</b> `);
    } else {
      inner = `<p class="box-h">${esc(spec.label)}${head ? `: ${marked.parseInline(head)}` : ''}</p>${marked.parse(text.join('\n').trim())}`;
    }
    md.push(hold(`<aside class="box box-${spec.cls}">${inner}</aside>`));
  }
  endQuestion();
  endTerms();

  // 4. Markdown, then the held pieces back, the sections numbered, links to the live site.
  let html = String(marked.parse(md.join('\n'), { gfm: true }));
  for (let pass = 0; pass < 5 && html.includes('@@HOLD'); pass++) {
    html = html.replace(/<p>\s*@@HOLD(\d+)@@\s*<\/p>/g, (_, n) => held[Number(n)]).replace(/@@HOLD(\d+)@@/g, (_, n) => held[Number(n)]);
  }
  let n = 0;
  html = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, text) => `<h2><span class="num">${++n}</span><span>${text}</span></h2>`);
  html = html.replace(/<a href="([^"]*)"/g, (_, href) => `<a href="${esc(siteHref(href.replace(/&amp;/g, '&'), key))}"`);
  return { title, tagline, html };
}

/** The site's own fonts (webapp/src/styles/tokens.css), inlined so the PDF looks the same on any machine. */
export function fontFaces(root = ROOT) {
  const css = fs.readFileSync(path.join(root, 'webapp', 'src', 'styles', 'tokens.css'), 'utf8');
  return (css.match(/@font-face\s*\{[^}]*\}/g) || []).map((rule) => rule.replace(/url\("\/fonts\/([^"]+)"\)/g, (_, file) => {
    const data = fs.readFileSync(path.join(root, 'webapp', 'public', 'fonts', file)).toString('base64');
    return `url("data:font/woff2;base64,${data}")`;
  })).join('\n');
}

/** The page footer Chrome prints on every page. */
export const FOOTER = 'SDE Program · Free study notes · backendroadmap.com';

/**
 * The whole page to print. `facts` (sdeProgram.guideFacts): the kicker above the title ("Track 01: Introduction · Lecture 2 of 182"), the lecture's address
 * (offered in the header, where the reader finds the code that runs) and the next lecture (the last line).
 * @param {{ title: string, tagline?: string, html: string, facts?: { kicker?: string, url?: string, next?: string }, fonts?: string, brand?: string }} page
 */
export function guideDocument({ title, tagline, html, facts = {}, fonts = '', brand = 'SDE Program' }) {
  const url = facts.url || SITE;
  const shortUrl = url.replace(/^https?:\/\//, '');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
${fonts}
@page { size: A4; margin: 16mm 17mm 18mm 17mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 400 9.8pt/1.6 Inter, "Segoe UI", sans-serif; color: #273349; }
a { color: #2563eb; text-decoration: none; }
b, strong { font-weight: 650; color: #1e293b; }
code { font: 500 8.6pt/1.4 "JetBrains Mono", Consolas, monospace; background: #f1f3f6; color: #1e293b; padding: 1px 4px; border-radius: 3px; }
/* "<=" prints as typed, never as one "≤" glyph: see the rule at the end of the sheet. */

.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; padding-bottom: 12px; margin-bottom: 14px; border-bottom: 1px solid #e5e0d5; }
.kicker { margin: 0 0 4px; font-size: 7.6pt; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: #64748b; }
h1 { margin: 0; font-size: 22pt; line-height: 1.15; font-weight: 800; color: #1e293b; letter-spacing: -.015em; text-wrap: balance; }
.tagline { margin: 4px 0 0; font-size: 10.5pt; font-style: italic; color: #2563eb; }
.lecture-link { flex: 0 0 170px; padding: 8px 10px; border: 1px solid #c9d8f6; border-radius: 8px; background: #f5f8fe; font-size: 7.4pt; line-height: 1.45; color: #475569; }
.lecture-link b { display: block; margin-bottom: 2px; font-size: 7.8pt; color: #1e293b; }
.lecture-link a { overflow-wrap: anywhere; }

h2 { display: flex; align-items: center; gap: 8px; margin: 20px 0 7px; font-size: 13pt; line-height: 1.25; font-weight: 750; color: #1e293b; break-after: avoid; }
h2 .num { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 19px; height: 19px; border-radius: 50%; background: #111827; color: #fff; font-size: 8.4pt; font-weight: 700; }
h3 { margin: 14px 0 5px; font-size: 10.6pt; font-weight: 700; color: #1e293b; break-after: avoid; }
p, li { margin: 0 0 6px; orphans: 3; widows: 3; }
ul, ol { margin: 0 0 8px; padding-left: 18px; }
li::marker { color: #64748b; }

table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 8.6pt; line-height: 1.45; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { background: #1e2a44; color: #fff; font-weight: 600; text-align: left; padding: 6px 9px; }
td { padding: 6px 9px; border-bottom: 1px solid #ece6da; vertical-align: top; }
tbody tr:nth-child(odd) td { background: #fbf8f1; }
td:first-child { font-weight: 600; color: #1e293b; }

.box { margin: 10px 0 12px; padding: 9px 13px; border-radius: 8px; border: 1px solid; break-inside: avoid; }
.box > :last-child { margin-bottom: 0; }
.box ul { margin-bottom: 0; }
.box-h { margin: 0 0 4px; font-size: 7.8pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.box-oneline { background: #e8f0fd; border-color: #c9d8f6; border-left: 4px solid #2563eb; color: #1e293b; font-size: 10.2pt; }
.box-oneline .lead { color: #2563eb; }
.box-oneline .box-h { color: #2563eb; }
.box-worked { background: #ecf8f1; border-color: #a7dcbf; }
.box-worked .box-h { color: #15803d; }
.box-mistakes { background: #fdecef; border-color: #f5b5c3; }
.box-mistakes .box-h { color: #be123c; }
.box-model { background: #f3effd; border-color: #cdbdf6; }
.box-model .box-h { color: #6d28d9; }
.box-say { background: #fff6ec; border-color: #fbd3a5; }
.box-say .box-h { color: #c2410c; }
.box-cheat { background: #f1f3f6; border-color: #d5dbe3; }
.box-cheat .box-h { color: #1e293b; }

figure { margin: 10px 0 12px; }
figure.diagram { padding: 12px 12px 8px; border: 1px solid #ece6da; border-radius: 8px; background: #fdfbf7; break-inside: avoid; }
figure.diagram svg { display: block; margin: 0 auto; max-width: 100%; height: auto; }
figure.diagram figcaption { margin-top: 8px; font-size: 8pt; color: #475569; }
figure.diagram .sub { font-size: 10.5px; color: #64748b; font-weight: 400; }
/* A :::dark node: Mermaid gives the node its class name, but its classDef colour does not reach the <b> title of a "Title|small print" label. */
figure.diagram .node.dark .nodeLabel, figure.diagram .node.dark b { color: #ffffff; }
figure.diagram .node.dark .sub { color: #cbd5e1; }
figure.pseudo { padding: 0; border-radius: 8px; background: #1e293b; overflow: hidden; break-inside: avoid; }
figure.pseudo figcaption { padding: 6px 12px 0; font-size: 7pt; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #94a3b8; }
figure.pseudo pre { margin: 0; padding: 6px 12px 10px; font: 400 8.2pt/1.55 "JetBrains Mono", Consolas, monospace; color: #e2e8f0; white-space: pre-wrap; }
.ps-k { color: #93c5fd; font-weight: 600; }
.ps-c { color: #94a3b8; font-style: italic; }
.ps-s { color: #86efac; }
.ps-n { color: #fdba74; }
pre.plain { margin: 8px 0 12px; padding: 8px 12px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; font: 400 8.2pt/1.5 "JetBrains Mono", Consolas, monospace; color: #1e293b; white-space: pre-wrap; break-inside: avoid; }

.qa { margin: 0 0 9px; padding: 1px 0 1px 11px; border-left: 4px solid #ea7a2b; break-inside: avoid; }
.qa .q { margin: 0 0 3px; font-weight: 650; color: #1e293b; }
.qa .qn { color: #c2410c; }
.qa > :last-child { margin-bottom: 0; }
.tag { display: inline-block; margin-left: 5px; padding: 0 7px; border: 1px solid; border-radius: 99px; font-size: 6.6pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; vertical-align: 1px; line-height: 1.6; }
.tag-basic { color: #15803d; border-color: #15803d; }
.tag-tricky { color: #e11d48; border-color: #e11d48; }
.tag-scenario { color: #2563eb; border-color: #2563eb; }

.terms ul { columns: 2; column-gap: 22px; padding-left: 0; list-style: none; }
.terms li { break-inside: avoid; font-size: 8.8pt; }

.closing { break-inside: avoid; }
.end { display: flex; justify-content: space-between; gap: 12px; margin-top: 10px; padding-top: 6px; border-top: 1px solid #e5d9b8; font-size: 8.4pt; color: #475569; }

/* Important because every "font:" shorthand resets ligatures, and "figure.pseudo pre" outranks a plain "pre" whatever the order. */
code, pre, pre * { font-variant-ligatures: none !important; }
</style></head>
<body>
<header class="top">
  <div><p class="kicker">${esc(brand)}${facts.kicker ? ` · ${esc(facts.kicker)}` : ''}</p><h1>${esc(title)}</h1>${tagline ? `<p class="tagline">${esc(tagline)}</p>` : ''}</div>
  <div class="lecture-link"><b>The full lecture</b>with code you can run, exercises and a quiz:<br><a href="${esc(url)}">${esc(shortUrl).replace(/\//g, '/<wbr>')}</a></div>
</header>
${closeWith(html, `<div class="end"><span>${facts.next ? `Next: ${esc(facts.next)}` : ''}</span><span>backendroadmap.com</span></div>`)}
</body></html>`;
}

/** The last line travels with the guide's last paragraph, so it never prints alone on a page of its own. */
export function closeWith(html, end) {
  const body = String(html).trimEnd();
  const at = body.endsWith('</p>') ? body.lastIndexOf('<p>') : -1;
  return at < 0 ? `${body}\n${end}` : `${body.slice(0, at)}<div class="closing">${body.slice(at)}\n${end}</div>`;
}
