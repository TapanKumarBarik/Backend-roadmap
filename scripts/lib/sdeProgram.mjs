// The SDE Program's written lectures (content/sde-program): their code examples and their PDFs.
//
// Every code example of a written lecture is a carousel with one slide per language of site.config.json -> sdeProgram.languages, in that order, each slide its
// code and then a ```text block with what it prints. Adding a language there makes every example that lacks it a problem (npm run check:sde), so nothing is
// half-translated by accident. A lecture that needs one also has a PDF: its study guide printed (scripts/build/build-sde-pdfs.mjs), recorded in a manifest with a
// hash of the guide it was made from, so a changed guide is known to need a new PDF.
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
//
// A lecture's PDF is not the lecture printed: it is a study guide written for paper (STUDY-GUIDE.md in the lecture's folder, which the site does not show as a
// page), that explains the ideas in depth with diagrams and pseudocode, never code in a language. A lecture without a guide (one that does not need it) has no PDF.

/** A lecture's study guide, if it has one. */
export const guidePath = (lectureFile) => path.join(path.dirname(lectureFile), SDE.pdf.guideFile);

/** Fences a study guide may use: pseudocode, diagrams and plain text. Anything else is code in a language, which belongs in the lecture. */
export const GUIDE_FENCES = new Set(['pseudo', 'mermaid', 'text', '']);

/** The widest pseudocode line that prints without wrapping. */
export const PSEUDO_WIDTH = 88;

/** What is wrong with a study guide, as sentences: code in a language, a pseudocode line too wide to print, or no title. */
export function guideProblems(markdown) {
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');
  const problems = [];
  if (!lines.some((l) => /^#\s+\S/.test(l))) problems.push('it has no "# Title" line');
  for (const b of fencedBlocks(lines)) {
    const lang = b.lang.toLowerCase();
    if (!GUIDE_FENCES.has(lang)) problems.push(`line ${b.line}: a \`\`\`${lang} block; a study guide shows pseudocode only (\`\`\`pseudo), the code in a language stays in the lecture`);
    if (lang === 'pseudo') {
      b.body.split('\n').forEach((l, k) => {
        if (l.length > PSEUDO_WIDTH) problems.push(`line ${b.line + 1 + k}: a pseudocode line of ${l.length} characters; at most ${PSEUDO_WIDTH} fit the printed page without wrapping`);
      });
    }
  }
  return problems;
}

/** Where a lecture's PDF is: `file` from the site's public folder (also its address on the site, with a leading slash), `abs` on disk. */
export function pdfPathOf(key, publicRoot = PUBLIC_ROOT) {
  const file = `${SDE.pdf.folder}/${key}.pdf`;
  return { file, href: `/${file}`, abs: path.join(publicRoot, ...file.split('/')) };
}

// A lecture can point to an explicitly named workbook owned by another lecture
// in the same track. Only the owner is built and listed in the PDF manifest.
export function sharedGuideOf(markdown, track) {
  const link = /^> \*\*Shared workbook\*\* \[[^\]\n]+\]\((\/notes\/sde-program\/[^)\s]+\.pdf)\)/m.exec(markdown);
  if (!link) return null;
  const match = /^\/notes\/sde-program\/([a-z0-9-]+)\/([a-z0-9-]+)\.pdf$/.exec(link[1]);
  return match && match[1] === track ? match[1] + '/' + match[2] : null;
}

// The download note at the top of a lecture that has a PDF, written by the PDF builder. Older builds wrote "Download these notes".
const PDF_NOTE = /^> \[!TIP\]\n> \*\*PDF:\*\* \[Download [^\]\n]+\]\(\/[^)\s]+\.pdf\)[^\n]*\n(?:\n)?/m;

/** The lecture without its PDF note. */
export const stripPdfNote = (markdown) => String(markdown).replace(/\r\n/g, '\n').replace(PDF_NOTE, '');

/** Whether the lecture carries a PDF note. */
export const hasPdfNote = (markdown) => PDF_NOTE.test(String(markdown).replace(/\r\n/g, '\n'));

/** The PDF note for a lecture whose study guide prints to `pages` pages. */
export function pdfNote(key, pages) {
  return `> [!TIP]\n> **PDF:** [Download the study guide](${pdfPathOf(key).href}) (${pages} page${pages === 1 ? '' : 's'}): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.\n`;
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

/** What a PDF is made from, as a short hash: the study guide, what its header says (`facts`) and the layout version. */
export function sourceHash(guide, facts = {}, layoutVersion = SDE.pdf.layoutVersion) {
  const data = JSON.stringify({ layoutVersion, facts, guide: String(guide).replace(/\r\n/g, '\n') });
  return crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
}

/** The pages of a PDF that Chrome wrote: one "/Type /Page" object each ("/Type /Pages" is the list of them, not a page). */
export const countPages = (bytes) => (Buffer.from(bytes).toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;

export const manifestPath = (publicRoot = PUBLIC_ROOT) => path.join(publicRoot, ...SDE.pdf.manifest.split('/'));

/** The PDF manifest: { lectures: { key: { file, source, pages, bytes } } }. */
export function loadPdfManifest(file = manifestPath()) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { lectures: {} };
}

/** A guide's PDF: `current` (made from the guide as it is), `stale` (the guide changed since) or `missing`. */
export function pdfStatus(lecture, guide, facts, manifest, publicRoot = PUBLIC_ROOT) {
  const entry = manifest.lectures?.[lecture.key];
  if (!entry || !fs.existsSync(pdfPathOf(lecture.key, publicRoot).abs)) return 'missing';
  return entry.source === sourceHash(guide, facts) ? 'current' : 'stale';
}

// ---------------------------------------------------------------------------------------------------------------------------------------------- the header of a guide

/** Every lecture folder of the program, in order: [{ track, lecture, key, file }] (written or not). */
export function allLectures(sdeRoot = path.join(CONTENT_ROOT, SDE_DIR)) {
  const dirs = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && /^\d\d-/.test(e.name)).map((e) => e.name).sort() : []);
  return dirs(sdeRoot).flatMap((track) => dirs(path.join(sdeRoot, track)).map((lecture) => ({ track, lecture, key: `${track}/${lecture}`, file: path.join(sdeRoot, track, lecture, 'README.md') })));
}

const titleOf = (file) => {
  const line = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^#\s/.test(l)) : null;
  return line ? line.replace(/^#\s+/, '').trim() : '';
};

/**
 * What a guide's header and last line say about its lecture: `kicker` ("Track 01: Introduction · Lecture 2 of 182", from the lecture's own "**Track" line),
 * `url` (the lecture's page) and `next` ("Lecture 3 · Low-Level Design: The Basics", the following lecture, or '' for the last).
 */
export function guideFacts(lecture, sdeRoot = path.join(CONTENT_ROOT, SDE_DIR)) {
  const readme = fs.readFileSync(lecture.file, 'utf8');
  const track = /^\*\*(Track [^*]+?)\*\*/m.exec(readme);
  const kicker = track ? track[1].split(' · ').filter((p) => /^(Track|Lecture)\b/.test(p)).join(' · ') : '';
  const all = allLectures(sdeRoot);
  const at = all.findIndex((l) => l.key === lecture.key);
  const next = at >= 0 && all[at + 1] ? all[at + 1] : null;
  const number = /Lecture (\d+) of/.exec(kicker);
  const nextTitle = next ? titleOf(next.file) : '';
  return {
    kicker,
    url: `${config.site.url.replace(/\/$/, '')}${lectureUrl(lecture.key)}`,
    next: next && nextTitle ? `${number ? `Lecture ${Number(number[1]) + 1} · ` : ''}${nextTitle}` : ''
  };
}
