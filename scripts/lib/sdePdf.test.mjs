import test from 'node:test';
import assert from 'node:assert/strict';
import { config } from './config.mjs';
import { siteHref, pseudoHtml, diagramSource, DIAGRAM_COLOURS, guideHtml, guideDocument, closeWith } from './sdePdf.mjs';

const SITE = config.site.url.replace(/\/$/, '');
const KEY = '01-introduction/02-high-level-design-the-basics';
const re = (s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

test('every link in the PDF is an address on the live site', () => {
  assert.equal(siteHref('../01-dare-to-dream-how-this-program-works/README.md', KEY), `${SITE}/sde-program/01-introduction/01-dare-to-dream-how-this-program-works/`);
  assert.equal(siteHref('../../../lld/21-lld-interview-playbook/README.md#rubric', KEY), `${SITE}/lld/21-lld-interview-playbook/#rubric`);
  assert.equal(siteHref('../../09-lld-object-oriented-design/README.md', KEY), `${SITE}/sde-program/09-lld-object-oriented-design/`);
  assert.equal(siteHref('/practice/problem-map/', KEY), `${SITE}/practice/problem-map/`);
  assert.equal(siteHref('#glossary', KEY), `${SITE}/sde-program/${KEY}/#glossary`);
  assert.equal(siteHref('https://docs.python.org/3/', KEY), 'https://docs.python.org/3/');
});

test('pseudocode is coloured: its few words, numbers, "strings" and // comments; the rest is escaped text', () => {
  assert.equal(pseudoHtml('if x <= 10: return "a<b"  // why'),
    '<span class="ps-k">if</span> x &lt;= <span class="ps-n">10</span>: <span class="ps-k">return</span> <span class="ps-s">&quot;a&lt;b&quot;</span>  <span class="ps-c">// why</span>');
  assert.equal(pseudoHtml('format(info)'), 'format(info)', 'a word that only contains "for" or "in" is not one');
  assert.equal(pseudoHtml('a\nb').split('\n').length, 2, 'line by line');
});

test('a diagram gets the page\'s colours and two-line labels; a sequence diagram is left as written', () => {
  const flow = diagramSource('flowchart LR\n  A["Cart|adds lines up"]:::blue --> B');
  const lines = flow.split('\n');
  assert.equal(lines[0], 'flowchart LR');
  assert.equal(lines.filter((l) => l.trim().startsWith('classDef ')).length, Object.keys(DIAGRAM_COLOURS).length, 'one class per colour, after the first line');
  assert.match(flow, re(`A["<b>Cart</b><br><span class='sub'>adds lines up</span>"]:::blue --> B`));
  assert.match(diagramSource('classDiagram\n  class Cart:::blue'), /classDef blue fill:#eaf1fd/);
  assert.equal(diagramSource('sequenceDiagram\n  A->>B: hi'), 'sequenceDiagram\n  A->>B: hi');
});

const GUIDE = [
  '# High-Level Design: The Basics', '',
  '*the boxes are easy; the numbers choose them*', '',
  '> [!oneline] high-level design decides which parts a system has.', '',
  '## Two zoom levels', '',
  'See [lecture 1](../01-dare-to-dream-how-this-program-works/README.md).', '',
  '```mermaid', 'flowchart LR', '  A --> B', '```', '',
  'Figure: A typical web system.', '',
  '```pseudo', 'return 302', '```', '',
  '> [!worked] The URL shortener', '> Writes: **1,157 a second**.', '',
  '> [!model] A stateless server is like a call centre.', '',
  '## Key terms', '',
  '- **Cache:** a fast copy.', '- **Shard:** a slice.', '',
  '## Interview questions', '',
  '### Why stateless? {basic}', '', 'So any server can answer.', '',
  '### How long a code? {scenario}', '', 'Seven characters.', '',
  '> [!cheat]', '> - Ask first.', '',
  '**Further reading:** RFC 9110.', ''
].join('\n');

test('the guide\'s title and tagline go to the page header, not its body', () => {
  const { title, tagline, html } = guideHtml(GUIDE, KEY);
  assert.equal(title, 'High-Level Design: The Basics');
  assert.equal(tagline, 'the boxes are easy; the numbers choose them');
  assert.doesNotMatch(html, /<h1|the boxes are easy/);
  assert.doesNotMatch(html, /@@HOLD/);
});

test('sections are numbered; a diagram is a figure with its caption; pseudocode is a dark box', () => {
  const { html } = guideHtml(GUIDE, KEY);
  assert.deepEqual([...html.matchAll(/<h2><span class="num">(\d+)<\/span><span>([^<]+)<\/span><\/h2>/g)].map((m) => `${m[1]} ${m[2]}`),
    ['1 Two zoom levels', '2 Key terms', '3 Interview questions']);
  assert.match(html, /<figure class="diagram"><pre class="mermaid">flowchart LR\n[\s\S]*?<\/pre><figcaption><b>Figure 1\.<\/b> A typical web system\.<\/figcaption><\/figure>/);
  assert.doesNotMatch(html, /Figure:/, 'the caption line is not printed again');
  assert.match(html, re('<figure class="pseudo"><figcaption>Pseudocode</figcaption><pre><span class="ps-k">return</span> <span class="ps-n">302</span></pre></figure>'));
  assert.match(html, re(`<a href="${SITE}/sde-program/01-introduction/01-dare-to-dream-how-this-program-works/">lecture 1</a>`));
});

test('the boxes: the one-line idea leads with its label, a titled box names its kind, a one-line box is all body', () => {
  const { html } = guideHtml(GUIDE, KEY);
  assert.match(html, re('<aside class="box box-oneline"><p><b class="lead">In one line:</b> high-level design decides which parts a system has.</p>'));
  assert.match(html, re('<aside class="box box-worked"><p class="box-h">Worked example: The URL shortener</p><p>Writes: <strong>1,157 a second</strong>.</p>'));
  assert.match(html, re('<aside class="box box-model"><p class="box-h">Mental model</p><p>A stateless server is like a call centre.</p>'));
  assert.match(html, re('<aside class="box box-cheat"><p class="box-h">Cheat sheet</p><ul>'));
});

test('key terms print in two columns; each interview question is numbered and tagged, and a box ends its answer', () => {
  const { html } = guideHtml(GUIDE, KEY);
  assert.match(html, /<div class="terms">\s*<ul>\s*<li><strong>Cache:<\/strong> a fast copy\.<\/li>/);
  assert.match(html, re('<div class="qa"><p class="q"><span class="qn">Q1.</span> Why stateless? <span class="tag tag-basic">basic</span></p>'));
  assert.match(html, re('<span class="qn">Q2.</span> How long a code? <span class="tag tag-scenario">scenario</span>'));
  assert.match(html, /<p>Seven characters\.<\/p>\s*<\/div>\s*<aside class="box box-cheat">/, 'the cheat sheet is not inside the last answer');
  assert.match(html, /<\/aside>\s*<p><strong>Further reading:<\/strong> RFC 9110\.<\/p>\s*$/);
});

test('the printed page: the header names the program, track and lecture and links the lecture; the last line goes with the last paragraph', () => {
  const doc = guideDocument({
    title: 'T & U', tagline: 'a <b>', html: '<p>Text.</p>\n<p>Further reading.</p>\n',
    facts: { kicker: 'Track 01: Intro · Lecture 2 of 3', url: `${SITE}/sde-program/01-a/02-b/`, next: 'Lecture 3 · C' }
  });
  assert.match(doc, /<title>T &amp; U<\/title>/);
  assert.match(doc, re('<p class="kicker">SDE Program · Track 01: Intro · Lecture 2 of 3</p><h1>T &amp; U</h1><p class="tagline">a &lt;b&gt;</p>'));
  assert.match(doc, re(`<a href="${SITE}/sde-program/01-a/02-b/">`));
  assert.match(doc, /sde-program\/<wbr>01-a\/<wbr>02-b\/<wbr><\/a>/, 'the address may break after a slash, not mid-word');
  assert.match(doc, re('<p>Text.</p>\n<div class="closing"><p>Further reading.</p>\n<div class="end"><span>Next: Lecture 3 · C</span><span>backendroadmap.com</span></div></div>'));
  assert.match(doc, /code, pre, pre \* \{ font-variant-ligatures: none !important; \}/, 'pseudocode shows <= as typed, not as one sign');
});

test('a guide that ends in a box gets its last line after the box', () => {
  assert.equal(closeWith('<p>a</p>\n<aside class="box"><p>b</p></aside>\n', '<div class="end"></div>'), '<p>a</p>\n<aside class="box"><p>b</p></aside>\n<div class="end"></div>');
  assert.equal(closeWith('', '<div class="end"></div>'), '\n<div class="end"></div>');
});
