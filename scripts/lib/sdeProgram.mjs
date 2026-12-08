// The SDE Program's written lectures (content/sde-program): their code examples and their PDFs.
//
// Every code example of a written lecture is a carousel with one slide per language of site.config.json -> sdeProgram.languages, in that order, each slide its
// code and then a ```text block with what it prints. Adding a language there makes every example that lacks it a problem (npm run check:sde), so nothing is
// half-translated by accident. Each written lecture also has a PDF (scripts/build/build-sde-pdfs.mjs), recorded in a manifest with a hash of the lecture it was
// made from, so a changed lecture is known to need a new PDF.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, CONTENT_ROOT, config, isPlaceholderText } from './config.mjs';

export const SDE_DIR = 'sde-program';
export const SDE = config.sdeProgram;
/** @type {{ id: string, fence: string, label: string, ext: string, run: string[] }[]} */
export const LANGUAGES = SDE.languages;
export const PUBLIC_ROOT = path.join(ROOT, 'webapp', 'public');

// ---------------------------------------------------------------------------------------------------------------------------------------------- lectures

/** The lectures whose notes are written (their page no longer carries the "not written yet" marker), in program order. */
export function writtenLectures(sdeRoot = path.join(CONTENT_ROOT, SDE_DIR)) {
  const dirs = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && /^\d\d-/.test(e.name)).map((e) => e.name).sort() : []);
  const out = [];
  for (const track of dirs(sdeRoot)) {
    for (const lecture of dirs(path.join(sdeRoot, track))) {
      const file = path.join(sdeRoot, track, lecture, 'README.md');
      if (fs.existsSync(file) && !isPlaceholderText(fs.readFileSync(file, 'utf8'))) out.push({ track, lecture, key: `${track}/${lecture}`, file });
    }
  }
  return out;
}

/** A lecture's page on the site. */
export const lectureUrl = (key) => `/${SDE_DIR}/${key}/`;

// ---------------------------------------------------------------------------------------------------------------------------------------------- examples

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
const SLIDE = /^\s*<!--\s*slide\s*-->\s*$/;
const ALIASES = { py: 'python', js: 'javascript', node: 'javascript', mjs: 'javascript', ts: 'typescript', golang: 'go', cs: 'csharp' };
/** A fence's language, as the config names it ("py" is "python"). */
export const canonicalLang = (lang) => { const l = String(lang || '').toLowerCase(); return ALIASES[l] || l; };

/** The fenced blocks of some markdown lines, each { lang, body, line (1-based, of the opening fence) }; `offset` is the line number of lines[0] minus one. */
function fencedBlocks(lines, offset = 0) {
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const open = FENCE.exec(lines[i]);
    if (!open) continue;
    const [, marks, lang] = open;
    const close = new RegExp(`^ {0,3}${marks[0] === '`' ? '`' : '~'}{${marks.length},}\\s*$`);
    let j = i + 1;
    while (j < lines.length && !close.test(lines[j])) j++;
    blocks.push({ lang, body: lines.slice(i + 1, j).join('\n'), line: offset + i + 1, marks });
    i = j;
  }
  return blocks;
}

/**
 * The slides of a carousel's body, each { lang (canonical), code, output (the text block after the code, or null), line }. A slide marker inside a code block
 * is code, not a marker. `line` is the carousel's opening line, so the slides' lines are the file's.
 */
export function carouselSlides(bodyText, line = 0) {
  const body = String(bodyText).split('\n');
  const slides = [];
  let start = 0;
  const flush = (end) => {
    const inner = fencedBlocks(body.slice(start, end), line + start);
    const code = inner.find((b) => !['text', 'output', ''].includes(b.lang));
    if (!code) return;
    const after = inner[inner.indexOf(code) + 1];
    slides.push({ lang: canonicalLang(code.lang), code: code.body, output: after && ['text', 'output'].includes(after.lang) ? after.body : null, line: code.line });
  };
  let inFence = null;
  for (let k = 0; k < body.length; k++) {
    const f = FENCE.exec(body[k]);
    if (!inFence && f) inFence = new RegExp(`^ {0,3}${f[1][0] === '`' ? '`' : '~'}{${f[1].length},}\\s*$`);
    else if (inFence && inFence.test(body[k])) inFence = null;
    else if (!inFence && SLIDE.test(body[k])) { flush(k); start = k + 1; }
  }
  flush(body.length);
  return slides;
}

/**
 * The code examples of a lecture: `carousels` (each { line, slides: [{ lang, code, output, line }] }, `lang` canonical, `output` the text block after the code
 * or null) and `loose`, the code blocks in one of `languages` that are not in a carousel ({ lang, line }).
 */
export function codeExamples(markdown, languages = LANGUAGES) {
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');
  const fences = new Set(languages.map((l) => l.fence));
  const carousels = [];
  const loose = [];
  for (const block of fencedBlocks(lines)) {
    if (block.marks.length >= 4 && block.lang === 'carousel') {
      carousels.push({ line: block.line, slides: carouselSlides(block.body, block.line) });
    } else if (fences.has(canonicalLang(block.lang))) {
      loose.push({ lang: canonicalLang(block.lang), line: block.line });
    }
  }
  return { carousels, loose };
}

/** What is wrong with a lecture's examples against the program's languages, as sentences (empty when every example has every language, in order, with its output). */
export function languageProblems(markdown, languages = LANGUAGES) {
  const label = Object.fromEntries(languages.map((l) => [l.fence, l.label]));
  const want = languages.map((l) => l.fence);
  const names = want.map((f) => label[f]).join(', ');
  const { carousels, loose } = codeExamples(markdown, languages);
  const problems = [];
  for (const b of loose) problems.push(`line ${b.line}: a ${label[b.lang]} example outside a carousel; put it in one, with a slide for each language (${names})`);
  for (const c of carousels) {
    const got = c.slides.map((s) => s.lang);
    for (const f of want) if (!got.includes(f)) problems.push(`line ${c.line}: the example has no ${label[f]} slide`);
    for (const s of c.slides) {
      if (!want.includes(s.lang)) problems.push(`line ${s.line}: a ${s.lang || 'plain'} slide, but the program's languages are ${names} (site.config.json, sdeProgram.languages)`);
      else if (s.output === null) problems.push(`line ${s.line}: the ${label[s.lang]} slide shows no output: put a \`\`\`text block with what it prints right after its code`);
    }
    const order = got.filter((f) => want.includes(f));
    if (want.every((f) => got.includes(f)) && order.join() !== want.filter((f) => order.includes(f)).join()) problems.push(`line ${c.line}: the slides are in the order ${order.map((f) => label[f]).join(', ')}; the program's order is ${names}`);
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------- PDFs

/** Where a lecture's PDF is: `file` from the site's public folder (also its address on the site, with a leading slash), `abs` on disk. */
export function pdfPathOf(key, publicRoot = PUBLIC_ROOT) {
  const file = `${SDE.pdf.folder}/${key}.pdf`;
  return { file, href: `/${file}`, abs: path.join(publicRoot, ...file.split('/')) };
}

// The download note at the top of a written lecture, written by the PDF builder. It is not part of what the PDF is made from.
const PDF_NOTE = /^> \[!TIP\]\n> \*\*PDF:\*\* \[Download these notes\]\(\/[^)\s]+\.pdf\)[^\n]*\n(?:\n)?/m;

/** The lecture without its PDF note. */
export const stripPdfNote = (markdown) => String(markdown).replace(/\r\n/g, '\n').replace(PDF_NOTE, '');

/** The PDF note for a lecture whose PDF has `pages` pages. */
export function pdfNote(key, pages, languages = LANGUAGES) {
  const langs = languages.map((l) => l.label);
  const code = langs.length > 1 ? `, code in ${langs.slice(0, -1).join(', ')} and ${langs[langs.length - 1]}` : '';
  return `> [!TIP]\n> **PDF:** [Download these notes](${pdfPathOf(key).href}) (${pages} page${pages === 1 ? '' : 's'}${code}) to read offline or print.\n`;
}

/** The lecture with its PDF note (replacing an old one): under the line that says where the lecture sits ("**Track ..."), or else under the title. */
export function withPdfNote(markdown, note) {
  const lines = stripPdfNote(markdown).split('\n');
  let at = lines.findIndex((l) => l.startsWith('**Track '));
  if (at < 0) at = lines.findIndex((l) => /^#\s/.test(l));
  if (at < 0) return `${note}\n${lines.join('\n')}`;
  // after the line and the blank line that follows it
  const insert = lines[at + 1] === '' ? at + 2 : at + 1;
  lines.splice(insert, 0, ...note.replace(/\n$/, '').split('\n'), '');
  return lines.join('\n');
}

/** What the PDF is made from, as a short hash: the lecture (without its PDF note), the languages and the layout version. */
export function sourceHash(markdown, languages = LANGUAGES, layoutVersion = SDE.pdf.layoutVersion) {
  const data = JSON.stringify({ layoutVersion, languages: languages.map((l) => l.fence), markdown: stripPdfNote(markdown) });
  return crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
}

/** The pages of a PDF that Chrome wrote: one "/Type /Page" object each ("/Type /Pages" is the list of them, not a page). */
export const countPages = (bytes) => (Buffer.from(bytes).toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;

export const manifestPath = (publicRoot = PUBLIC_ROOT) => path.join(publicRoot, ...SDE.pdf.manifest.split('/'));

/** The PDF manifest: { lectures: { key: { file, source, pages, bytes } } }. */
export function loadPdfManifest(file = manifestPath()) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { lectures: {} };
}

/** A lecture's PDF: `current` (made from the lecture as it is), `stale` (the lecture changed since) or `missing`. */
export function pdfStatus(lecture, markdown, manifest, publicRoot = PUBLIC_ROOT) {
  const entry = manifest.lectures?.[lecture.key];
  if (!entry || !fs.existsSync(pdfPathOf(lecture.key, publicRoot).abs)) return 'missing';
  return entry.source === sourceHash(markdown) ? 'current' : 'stale';
}
