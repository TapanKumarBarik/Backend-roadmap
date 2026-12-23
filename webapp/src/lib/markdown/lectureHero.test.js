import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdownDoc } from './markdown.js';
import { renderHero, heroHtml } from './lectureHero.js';
import { createStash, restore } from './htmlStash.js';
import { HERO_TOPICS, motifSvg } from './lectureMotifs.js';

const TRACK = '**Track 02: Problem Solving Foundations 1 · Lecture 5 of 182 · Day 6** · Prerequisites: [Introduction to Problem Solving](../01/README.md) (lecture 4)';

function hero(markdown) {
  const store = createStash();
  return restore(renderHero(markdown, store), store);
}

test('a marker over the Track line becomes the strip: the number, the topic, the track, the day and the prerequisites, beside a drawing', () => {
  const html = hero(`# Title\n\n<!-- hero: bits -->\n${TRACK}\n\n## Roadmap\n`);
  assert.match(html, /<div class="lec-hero" data-hue="bits">/);
  assert.match(html, /<span class="lec-hero__n">5<\/span><span class="lec-hero__of">of 182<\/span>/);
  assert.match(html, /<p class="lec-hero__topic">Bits and number systems<\/p>/);
  assert.match(html, /<strong>Track 02: Problem Solving Foundations 1<\/strong><span class="lec-hero__chip">Day 6<\/span>/);
  assert.match(html, /<div class="lec-hero__pre"><p>Prerequisites: <a href="..\/01\/README.md">Introduction to Problem Solving<\/a> \(lecture 4\)<\/p>/);
  assert.match(html, /<div class="lec-hero__art" aria-hidden="true"><svg /);
  assert.doesNotMatch(html, /hero: bits/, 'the marker itself is gone');
  assert.match(html, /## Roadmap/, 'the rest of the document is untouched');
});

test('a lecture the strip does not draw reads exactly as before: no marker, an unknown topic, a marker over nothing, a marker in a code sample', () => {
  const plain = `# Title\n\n${TRACK}\n\n## Roadmap\n`;
  assert.equal(hero(plain), plain);
  for (const topic of ['nothing', 'constructor', 'toString', '__proto__']) {
    const text = `# Title\n\n<!-- hero: ${topic} -->\n${TRACK}\n`;
    assert.equal(hero(text), text, `${topic} is not a topic`);
  }
  const overNothing = '# Title\n\n<!-- hero: bits -->\n\n## Roadmap\n';
  assert.equal(hero(overNothing), overNothing);
  const inCode = '```md\n<!-- hero: bits -->\n' + TRACK + '\n```\n';
  assert.equal(hero(inCode), inCode, 'a lecture that shows the marker in a code sample keeps it');
});

test('a topic has its own colour, which two topics may share, and its drawing is a complete labelled SVG', () => {
  assert.match(hero(`<!-- hero: method -->\n${TRACK}\n`), /data-hue="maths"/);
  assert.match(hero(`<!-- hero: maths -->\n${TRACK}\n`), /data-hue="maths"/);
  for (const [topic, { label, hue }] of Object.entries(HERO_TOPICS)) {
    assert.ok(label && hue, `${topic} has a label and a colour`);
    const svg = motifSvg(topic);
    assert.match(svg, /^<svg viewBox="0 0 240 132" role="img" aria-label="[^"]+"/, `${topic} is a labelled SVG`);
    assert.ok(svg.endsWith('</svg>'), `${topic} is closed`);
    assert.doesNotMatch(svg, /NaN|undefined/, `${topic} drew from real numbers`);
    assert.doesNotMatch(svg, /fill="#|stroke="#|style=/, `${topic} takes its colours from the page`);
  }
  assert.equal(motifSvg('constructor'), '');
});

test('the drawings add up: the bits are 90 and the running totals are running totals', () => {
  assert.match(motifSvg('bits'), /aria-label="The bits 01011010 are the number 90"/);
  assert.match(motifSvg('prefix'), /aria-label="Six values and their running totals 3, 4, 8, 9, 14, 16"/);
  assert.match(motifSvg('recursion'), /aria-label="factorial\(3\) calls factorial\(2\), factorial\(1\) and factorial\(0\), which is 1; the answers 1, 1, 2, 6 come back up"/);
  assert.match(motifSvg('strings'), /aria-label="HELLO is 72, 69, 76, 76, 79 and hello is 104, 101, 108, 108, 111"/);
  assert.match(motifSvg('subsequence'), /aria-label="ace is a subsequence of abcde: the letters a, c and e, at positions 0, 2 and 4, kept in the same order"/);
  assert.match(motifSvg('linkedlist'), /aria-label="A linked list of four nodes, 10, 20, 30 and 40: the head points at the first, each node points at the next, and the last points at nothing"/);
  assert.match(motifSvg('search'), /aria-label="Ten sorted numbers, the middle one marked as the place to look and the five before it faded, because a look at the middle throws half of the list away"/);
  assert.match(motifSvg('stack'), /aria-label="A stack of four plates, 10, 20, 30 and 40, pushed in that order: only the top plate, 40, can be taken, with an arrow for a push and an arrow for a pop"/);
  assert.match(motifSvg('queue'), /aria-label="A queue of four people, 10, 20, 30 and 40, who joined in that order: only the front one, 10, is served next, with an arrow out at the front and an arrow in at the back"/);
  assert.match(motifSvg('heap'), /aria-label="A heap of seven values drawn as a tree with 1 on top, children 3 and 2, and below them 6, 4, 5 and 9, and under the tree the same seven values in a row, level by level"/);
  assert.match(motifSvg('python'), /aria-label="Three names, age, name and score, each with an arrow to its value: 30, the text Asha and 15"/);
  assert.match(motifSvg('tree'), /aria-label="A binary tree of seven nodes, 1 to 7: the root 1 on top with children 2 and 3, node 2 with children 4 and 5 and node 3 with children 6 and 7"/);
});

test('the introduction drawings add up: 182 lectures with one marked, five boxes for a request, three classes with two links', () => {
  const grid = motifSvg('program');
  assert.equal((grid.match(/<rect /g) || []).length, 182, 'one square per lecture');
  assert.equal((grid.match(/class="m-fill"/g) || []).length, 1, 'only the first is marked');
  assert.match(grid, /aria-label="The 182 lectures of the program as a grid, the first one marked"/);
  const request = motifSvg('hld');
  assert.equal((request.match(/<rect /g) || []).length, 5, 'user, load balancer, two app servers, database');
  assert.equal((request.match(/<path /g) || []).length, 5, 'five arrows');
  const classes = motifSvg('lld');
  assert.equal((classes.match(/<rect /g) || []).length, 3, 'three classes');
  assert.equal((classes.match(/<polygon /g) || []).length, 1, 'one diamond: the cart owns its lines');
  for (const topic of ['program', 'hld', 'lld']) assert.equal(HERO_TOPICS[topic].hue, topic, `${topic} has a colour of its own`);
});

test('the sorting drawing shows the same six values twice, once as they came and once in order', () => {
  const art = motifSvg('sorting');
  assert.match(art, /aria-label="The values 5, 2, 8, 1, 7, 3 as bars, then in order: 1, 2, 3, 5, 7, 8"/);
  assert.equal((art.match(/<rect /g) || []).length, 12, 'six bars before and six after');
  assert.equal((art.match(/class="m-fill"/g) || []).length, 6, 'the sorted six are drawn in the strong colour');
  assert.equal(HERO_TOPICS.sorting.hue, 'arrays', 'it shares the arrays colour, which costs the first page no stylesheet');
});

test("the hashing drawing is the lecture's table: eight keys in seven buckets, the three that joined a used bucket drawn dark", () => {
  const art = motifSvg('hashing');
  assert.match(art, /aria-label="The keys 18, 41, 22, 44, 59, 32, 31, 73 in a table of 7 buckets, by key mod 7"/);
  assert.equal((art.match(/<rect /g) || []).length, 7 + 8, 'seven buckets and eight keys');
  assert.equal((art.match(/class="m-fill"/g) || []).length, 3, '31, 73 and 32 each landed in a bucket that already held a key');
  assert.equal(HERO_TOPICS.hashing.hue, 'prefix', 'it shares the prefix colour, which costs the first page no stylesheet');
});

test('a bold line that is not a Track line still makes a strip, and what it holds is escaped', () => {
  const html = heroHtml('arrays', '**A <b>odd</b> & title · Day 1**');
  assert.match(html, /<strong>A &lt;b&gt;odd&lt;\/b&gt; &amp; title<\/strong><span class="lec-hero__chip">Day 1<\/span>/);
  assert.doesNotMatch(html, /lec-hero__id/, 'no lecture number to draw');
  const plain = heroHtml('arrays', 'Only a plain line.');
  assert.match(plain, /<p>Only a plain line\.<\/p>/);
});

test('the whole page: the strip and the five ideas come out of the markdown the lectures are written in', () => {
  const html = renderMarkdownDoc(`# Title\n\n<!-- hero: complexity -->\n${TRACK}\n\n> [!sixty]\n> 1. **One.** First `+ '`x`' + `.\n> 2. **Two.** Second.\n\n> [!TIP]\n> A tip.\n\n## Roadmap\n\nText.\n`);
  assert.match(html, /<div class="lec-hero" data-hue="complexity">/);
  assert.match(html, /<div class="cblock cblock-sixty"><div class="cblock-h">In 60 seconds<\/div>/);
  assert.equal((html.match(/<li>/g) || []).length, 2, 'the card is a list of its ideas');
  assert.match(html, /<div class="cblock cblock-tip">/, 'the blocks after it still render');
  assert.match(html, /<h2[^>]*>Roadmap<\/h2>/);
});
