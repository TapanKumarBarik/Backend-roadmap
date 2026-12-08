import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from './config.mjs';
import {
  LANGUAGES, canonicalLang, carouselSlides, codeExamples, languageProblems, pdfNote, withPdfNote, stripPdfNote, sourceHash, countPages, pdfStatus, pdfPathOf, writtenLectures
} from './sdeProgram.mjs';

const PY = { id: 'python', fence: 'python', label: 'Python', ext: '.py', run: ['python', '{file}'] };
const JS = { id: 'javascript', fence: 'javascript', label: 'JavaScript', ext: '.js', run: ['node', '{file}'] };
const GO = { id: 'go', fence: 'go', label: 'Go', ext: '.go', run: ['go', 'run', '{file}'] };
const langs = [PY, JS];

const fence = (lang, body) => ['```' + lang, body, '```'].join('\n');
const slide = (lang, code, out = 'hi') => [fence(lang, code), '', ...(out === null ? [] : [fence('text', out)])].join('\n');
const carousel = (...slides) => ['````carousel', '', slides.join('\n\n<!-- slide -->\n\n'), '', '````'].join('\n');
const lecture = (...parts) => ['# A lecture', '', '**Track 01: Intro · Lecture 1 of 3**', '', 'Some text.', '', ...parts, ''].join('\n');

test('the program\'s languages come from site.config.json, Python first', () => {
  assert.deepEqual(LANGUAGES.map((l) => l.fence), config.sdeProgram.languages.map((l) => l.fence));
  assert.equal(LANGUAGES[0].fence, 'python');
  for (const l of LANGUAGES) assert.ok(l.label && l.ext && l.run.includes('{file}'), `${l.id} says how to show and run it`);
});

test('a fence\'s other names are the same language', () => {
  assert.equal(canonicalLang('py'), 'python');
  assert.equal(canonicalLang('JS'), 'javascript');
  assert.equal(canonicalLang('node'), 'javascript');
  assert.equal(canonicalLang('python'), 'python');
});

test('a carousel\'s slides: each language\'s code and the output under it; a slide marker inside code is code', () => {
  const body = [slide('python', 'print("hi")'), '<!-- slide -->', slide('js', '// <!-- slide -->\nconsole.log("hi")', 'hi\n')].join('\n');
  const slides = carouselSlides(body, 10);
  assert.equal(slides.length, 2);
  assert.deepEqual(slides.map((s) => s.lang), ['python', 'javascript']);
  assert.equal(slides[1].code, '// <!-- slide -->\nconsole.log("hi")');
  assert.equal(slides[0].output, 'hi');
  assert.equal(slides[0].line, 11, 'the line of the code fence in the file');
  assert.equal(carouselSlides(slide('python', 'x = 1', null))[0].output, null);
});

test('an example in every language, in order, each with its output, has no problems', () => {
  const md = lecture(carousel(slide('python', 'print(1)'), slide('javascript', 'console.log(1)')));
  assert.deepEqual(languageProblems(md, langs), []);
  assert.equal(codeExamples(md, langs).carousels.length, 1);
});

test('each way an example can fall short of the program\'s languages is named, with its line', () => {
  const loose = languageProblems(lecture(fence('python', 'print(1)')), langs);
  assert.equal(loose.length, 1);
  assert.match(loose[0], /^line 7: a Python example outside a carousel/);

  assert.match(languageProblems(lecture(carousel(slide('python', 'print(1)'))), langs).join('\n'), /has no JavaScript slide/);
  assert.match(languageProblems(lecture(carousel(slide('python', 'print(1)'), slide('javascript', 'console.log(1)', null))), langs).join('\n'), /the JavaScript slide shows no output/);
  assert.match(languageProblems(lecture(carousel(slide('javascript', 'console.log(1)'), slide('python', 'print(1)'))), langs).join('\n'), /in the order JavaScript, Python; the program's order is Python, JavaScript/);
  assert.match(languageProblems(lecture(carousel(slide('python', 'print(1)'), slide('javascript', 'x'), slide('ruby', 'puts 1'))), langs).join('\n'), /a ruby slide, but the program's languages are Python, JavaScript/);
});

test('adding a language to the config makes every example without it a problem, and nothing else', () => {
  const md = lecture(carousel(slide('python', 'print(1)'), slide('javascript', 'console.log(1)')));
  assert.deepEqual(languageProblems(md, [PY, JS, GO]), ['line 7: the example has no Go slide']);
  // other code (a shell command, a diagram) is not an example and needs no languages
  assert.deepEqual(languageProblems(lecture(fence('bash', 'npm test'), fence('mermaid', 'flowchart TD\n  A --> B')), [PY, JS, GO]), []);
});

test('the PDF note goes under the "Track" line, replaces an old one, and comes out cleanly', () => {
  const md = lecture('More text.');
  const note = pdfNote('01-intro/01-a', 12, langs);
  assert.equal(note, `> [!TIP]\n> **PDF:** [Download these notes](/${config.sdeProgram.pdf.folder}/01-intro/01-a.pdf) (12 pages, code in Python and JavaScript) to read offline or print.\n`);
  assert.match(pdfNote('01-intro/01-a', 1, [PY]), /\(1 page\) to read/, 'one language: no "code in" list');
  const once = withPdfNote(md, note);
  assert.equal(once.split('\n')[4], '> [!TIP]', 'after the Track line and its blank line');
  assert.equal(withPdfNote(once, pdfNote('01-intro/01-a', 13, langs)).match(/\[!TIP\]/g).length, 1, 'a new note replaces the old');
  assert.equal(stripPdfNote(once), md);
  assert.match(withPdfNote('# Title\n\nText\n', note), /^# Title\n\n> \[!TIP\]/, 'no Track line: under the title');
});

test('what a PDF is made from: the lecture without its note, the languages and the layout', () => {
  const md = lecture('Text.');
  assert.equal(sourceHash(withPdfNote(md, pdfNote('k', 3, langs)), langs, 1), sourceHash(md, langs, 1), 'the note does not change it');
  assert.equal(sourceHash(md.replace(/\n/g, '\r\n'), langs, 1), sourceHash(md, langs, 1), 'nor do line endings');
  assert.notEqual(sourceHash(md + 'More.', langs, 1), sourceHash(md, langs, 1));
  assert.notEqual(sourceHash(md, [PY, JS, GO], 1), sourceHash(md, langs, 1), 'a new language');
  assert.notEqual(sourceHash(md, langs, 2), sourceHash(md, langs, 1), 'a new layout');
});

test('a PDF\'s pages are its "/Type /Page" objects, not its "/Type /Pages" list', () => {
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Pages /Kids [2 0 R 3 0 R] >>\n2 0 obj << /Type /Page >>\n3 0 obj <</Type/Page/Parent 1 0 R>>\n%%EOF');
  assert.equal(countPages(pdf), 2);
});

test('a lecture\'s PDF is current, stale (the lecture changed) or missing', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sde-pdf-'));
  const key = '01-a/01-one';
  const md = lecture('Text.');
  const manifest = { lectures: { [key]: { file: pdfPathOf(key, root).file, source: sourceHash(md) } } };
  assert.equal(pdfStatus({ key }, md, manifest, root), 'missing', 'in the manifest but not on disk');
  fs.mkdirSync(path.dirname(pdfPathOf(key, root).abs), { recursive: true });
  fs.writeFileSync(pdfPathOf(key, root).abs, '%PDF');
  assert.equal(pdfStatus({ key }, md, manifest, root), 'current');
  assert.equal(pdfStatus({ key }, withPdfNote(md, pdfNote(key, 1)), manifest, root), 'current', 'the note it added does not make it stale');
  assert.equal(pdfStatus({ key }, md + 'A new paragraph.\n', manifest, root), 'stale');
  assert.equal(pdfStatus({ key: '01-a/02-two' }, md, manifest, root), 'missing');
  fs.rmSync(root, { recursive: true, force: true });
});

test('the written lectures are the pages without the "not written yet" marker, in program order', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sde-written-'));
  const page = (rel, text) => { fs.mkdirSync(path.join(root, rel), { recursive: true }); fs.writeFileSync(path.join(root, rel, 'README.md'), text); };
  page('02-b/01-x', '# X\n\nWritten.\n');
  page('01-a/02-y', '# Y\n\nWritten.\n');
  page('01-a/01-z', `# Z\n\n*Content for this module ${config.content.placeholderMarker}.*\n`);
  fs.mkdirSync(path.join(root, 'images'), { recursive: true });
  assert.deepEqual(writtenLectures(root).map((l) => l.key), ['01-a/02-y', '02-b/01-x']);
  fs.rmSync(root, { recursive: true, force: true });
});
