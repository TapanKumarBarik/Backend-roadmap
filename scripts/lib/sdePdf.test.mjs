import test from 'node:test';
import assert from 'node:assert/strict';
import { config } from './config.mjs';
import { exampleHtml, siteHref, lecturePrintHtml, printDocument } from './sdePdf.mjs';
import { pdfNote, withPdfNote } from './sdeProgram.mjs';

const SITE = config.site.url.replace(/\/$/, '');
const PY = { id: 'python', fence: 'python', label: 'Python', ext: '.py', run: ['python', '{file}'] };
const JS = { id: 'javascript', fence: 'javascript', label: 'JavaScript', ext: '.js', run: ['node', '{file}'] };
const langs = [PY, JS];
const KEY = '01-introduction/02-high-level-design-the-basics';

test('on paper an example is printed in every language, then its output once when they all print the same', () => {
  const html = exampleHtml([{ lang: 'python', code: 'print(1)', output: '1' }, { lang: 'javascript', code: 'console.log(1)', output: '1' }], langs);
  assert.deepEqual([...html.matchAll(/<figcaption>([^<]*)<\/figcaption>/g)].map((m) => m[1]), ['Python', 'JavaScript', 'Output (every language)']);
});

test('when the languages print different things, each output is under its own code', () => {
  const html = exampleHtml([{ lang: 'python', code: 'print(True)', output: 'True' }, { lang: 'javascript', code: 'console.log(true)', output: 'true' }], langs);
  assert.deepEqual([...html.matchAll(/<figcaption>([^<]*)<\/figcaption>/g)].map((m) => m[1]), ['Python', 'Output (Python)', 'JavaScript', 'Output (JavaScript)']);
});

test('a long code box may break across pages; a short one is kept whole', () => {
  const long = Array.from({ length: 60 }, (_, i) => `x${i} = ${i}`).join('\n');
  assert.match(exampleHtml([{ lang: 'python', code: long, output: null }], langs), /<figure class="code long">/);
  assert.match(exampleHtml([{ lang: 'python', code: 'x = 1', output: null }], langs), /<figure class="code">/);
});

test('every link in the PDF is an address on the live site', () => {
  assert.equal(siteHref('../01-dare-to-dream-how-this-program-works/README.md', KEY), `${SITE}/sde-program/01-introduction/01-dare-to-dream-how-this-program-works/`);
  assert.equal(siteHref('../../../lld/21-lld-interview-playbook/README.md#rubric', KEY), `${SITE}/lld/21-lld-interview-playbook/#rubric`);
  assert.equal(siteHref('../../09-lld-object-oriented-design/README.md', KEY), `${SITE}/sde-program/09-lld-object-oriented-design/`);
  assert.equal(siteHref('/practice/problem-map/', KEY), `${SITE}/practice/problem-map/`);
  assert.equal(siteHref('#glossary', KEY), `${SITE}/sde-program/${KEY}/#glossary`);
  assert.equal(siteHref('https://docs.python.org/3/', KEY), 'https://docs.python.org/3/');
});

test('the printed lecture: title, examples in every language, callouts by their site names, answers open, no PDF note and no "Next"', () => {
  const md = withPdfNote([
    '# High-Level Design: The Basics', '', '**Track 01: Introduction · Lecture 2 of 182**', '',
    '> [!pitfall] Drawing boxes in the first minute.', '',
    '````carousel', '', '```python', 'print(1)', '```', '', '```text', '1', '```', '', '<!-- slide -->', '', '```javascript', 'console.log(1)', '```', '', '```text', '1', '```', '', '````', '',
    '```mermaid', 'flowchart LR', '  A --> B', '```', '',
    '<details><summary><strong>Show answer</strong></summary>', '', 'It is **B**.', '', '</details>', '',
    'See [lecture 1](../01-dare-to-dream-how-this-program-works/README.md).', '',
    '## Next', '', '[Lecture 3](../03-low-level-design-the-basics/README.md)', ''
  ].join('\n'), pdfNote(KEY, 9, langs));
  const { title, html } = lecturePrintHtml(md, KEY, langs);
  assert.equal(title, 'High-Level Design: The Basics');
  assert.doesNotMatch(html, /Download these notes/, 'a PDF does not offer itself');
  assert.doesNotMatch(html, /Lecture 3/, 'the "Next" links are for the site');
  assert.match(html, /<aside class="callout callout-[a-z-]+"><p class="callout-h">[^<]+<\/p><p>Drawing boxes in the first minute\.<\/p>/);
  assert.match(html, /<figcaption>Python<\/figcaption>[\s\S]*<figcaption>JavaScript<\/figcaption>[\s\S]*Output \(every language\)/);
  assert.match(html, /<div class="diagram"><pre class="mermaid">flowchart LR\n {2}A --&gt; B<\/pre><\/div>/);
  assert.match(html, /<div class="answer"><p class="answer-h">Show answer<\/p>[\s\S]*<strong>B<\/strong>/);
  assert.doesNotMatch(html, /<details>|@@HOLD/);
  assert.match(html, new RegExp(`<a href="${SITE.replace(/\./g, '\\.')}/sde-program/01-introduction/01-dare-to-dream-how-this-program-works/">lecture 1</a>`));
});

test('the print page names the program and links the lecture\'s page', () => {
  const doc = printDocument({ title: 'T & U', html: '<p>x</p>', key: KEY });
  assert.match(doc, /<title>T &amp; U<\/title>/);
  assert.match(doc, new RegExp(`<a href="${SITE.replace(/\./g, '\\.')}/sde-program/${KEY}/">`));
  assert.match(doc, /font-variant-ligatures: none/, 'code shows <= as typed, not as a joined sign');
});
