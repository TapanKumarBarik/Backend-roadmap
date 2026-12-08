import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from './config.mjs';
import {
  LANGUAGES, canonicalLang, carouselSlides, codeExamples, languageProblems, pdfNote, withPdfNote, stripPdfNote, hasPdfNote, sourceHash, countPages, pdfStatus, pdfPathOf,
  writtenLectures, guideProblems, guidePath, PSEUDO_WIDTH, allLectures, guideFacts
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
  const note = pdfNote('01-intro/01-a', 12);
  assert.equal(note, `> [!TIP]\n> **PDF:** [Download the study guide](/${config.sdeProgram.pdf.folder}/01-intro/01-a.pdf) (12 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.\n`);
  assert.match(pdfNote('01-intro/01-a', 1), /\(1 page\):/);
  const once = withPdfNote(md, note);
  assert.equal(once.split('\n')[4], '> [!TIP]', 'after the Track line and its blank line');
  assert.ok(hasPdfNote(once));
  assert.equal(withPdfNote(once, pdfNote('01-intro/01-a', 13)).match(/\[!TIP\]/g).length, 1, 'a new note replaces the old');
  assert.equal(stripPdfNote(once), md);
  assert.match(withPdfNote('# Title\n\nText\n', note), /^# Title\n\n> \[!TIP\]/, 'no Track line: under the title');
  const old = withPdfNote(md, '> [!TIP]\n> **PDF:** [Download these notes](/notes/x.pdf) (9 pages, code in Python and JavaScript) to read offline or print.\n');
  assert.equal(stripPdfNote(old), md, 'the note older builds wrote comes out too');
  assert.ok(!hasPdfNote(lecture('> [!TIP]\n> A tip of the lecture\'s own.')), 'a tip that is not the PDF note stays');
});

test('a study guide shows pseudocode, diagrams and text, never code in a language, in lines that fit the page', () => {
  const guide = (...parts) => ['# A guide', '', ...parts, ''].join('\n');
  assert.deepEqual(guideProblems(guide(fence('pseudo', 'if x <= 0: fail'), fence('mermaid', 'flowchart TD\n  A --> B'), fence('text', '1'), fence('', 'plain'))), []);
  assert.deepEqual(guideProblems('No title.\n'), ['it has no "# Title" line']);
  const [python] = guideProblems(guide(fence('python', 'print(1)')));
  assert.match(python, /^line 3: a ```python block; a study guide shows pseudocode only/);
  const wide = 'x'.repeat(PSEUDO_WIDTH + 1);
  assert.deepEqual(guideProblems(guide(fence('pseudo', `ok\n${'y'.repeat(PSEUDO_WIDTH)}\n${wide}`))),
    [`line 6: a pseudocode line of ${PSEUDO_WIDTH + 1} characters; at most ${PSEUDO_WIDTH} fit the printed page without wrapping`]);
});

test('a lecture\'s study guide sits beside it, and the site does not show it as a page', () => {
  assert.equal(guidePath(path.join('a', 'b', 'README.md')), path.join('a', 'b', config.sdeProgram.pdf.guideFile));
  assert.ok(config.content.ignoredFiles.includes(config.sdeProgram.pdf.guideFile));
});

test('what a PDF is made from: the guide, what its header says and the layout', () => {
  const guide = '# G\n\nText.\n';
  const facts = { kicker: 'Track 01 · Lecture 2 of 3', url: 'u', next: 'Lecture 3 · C' };
  assert.equal(sourceHash(guide.replace(/\n/g, '\r\n'), facts, 1), sourceHash(guide, facts, 1), 'line endings do not change it');
  assert.notEqual(sourceHash(guide + 'More.', facts, 1), sourceHash(guide, facts, 1));
  assert.notEqual(sourceHash(guide, { ...facts, next: 'Lecture 3 · C, renamed' }, 1), sourceHash(guide, facts, 1), 'the next lecture got a new title');
  assert.notEqual(sourceHash(guide, facts, 2), sourceHash(guide, facts, 1), 'a new layout');
});

test('a PDF\'s pages are its "/Type /Page" objects, not its "/Type /Pages" list', () => {
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Pages /Kids [2 0 R 3 0 R] >>\n2 0 obj << /Type /Page >>\n3 0 obj <</Type/Page/Parent 1 0 R>>\n%%EOF');
  assert.equal(countPages(pdf), 2);
});

test('a guide\'s PDF is current, stale (the guide or its header changed) or missing', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sde-pdf-'));
  const key = '01-a/01-one';
  const guide = '# G\n\nText.\n';
  const facts = { kicker: 'k', url: 'u', next: 'n' };
  const manifest = { lectures: { [key]: { file: pdfPathOf(key, root).file, source: sourceHash(guide, facts) } } };
  assert.equal(pdfStatus({ key }, guide, facts, manifest, root), 'missing', 'in the manifest but not on disk');
  fs.mkdirSync(path.dirname(pdfPathOf(key, root).abs), { recursive: true });
  fs.writeFileSync(pdfPathOf(key, root).abs, '%PDF');
  assert.equal(pdfStatus({ key }, guide, facts, manifest, root), 'current');
  assert.equal(pdfStatus({ key }, guide + 'A new paragraph.\n', facts, manifest, root), 'stale');
  assert.equal(pdfStatus({ key }, guide, { ...facts, next: 'another' }, manifest, root), 'stale');
  assert.equal(pdfStatus({ key: '01-a/02-two' }, guide, facts, manifest, root), 'missing');
  fs.rmSync(root, { recursive: true, force: true });
});

test('a guide\'s header names its track and lecture, links the lecture, and its last line names the next one', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sde-facts-'));
  const page = (rel, text) => { fs.mkdirSync(path.join(root, rel), { recursive: true }); fs.writeFileSync(path.join(root, rel, 'README.md'), text); };
  page('01-a/01-one', '# One\n\n**Track 01: Intro · Lecture 1 of 3 · Day 1** · Prerequisites: none\n');
  page('01-a/02-two', `# Two\n\n*Content for this module ${config.content.placeholderMarker}.*\n`);
  page('02-b/01-three', '# Three\n\n**Track 02: B · Lecture 3 of 3 · Day 4**\n');
  const [one, two, three] = allLectures(root);
  assert.deepEqual(guideFacts(one, root), {
    kicker: 'Track 01: Intro · Lecture 1 of 3',
    url: `${config.site.url.replace(/\/$/, '')}/sde-program/01-a/01-one/`,
    next: 'Lecture 2 · Two'
  }, 'the next lecture counts even before it is written; the day is not in the header');
  assert.equal(guideFacts(two, root).next, 'Three', 'no "Lecture N of" line: the title alone');
  assert.equal(guideFacts(three, root).next, '', 'the last lecture');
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
