import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNext, parseSentence, nextHtml, renderNext } from './lectureNext.js';
import { renderMarkdownDoc } from './markdown.js';
import { createStash, restore } from './htmlStash.js';

const LINE = 'Previous: [Problem Solving Session](../02-problem-solving-session/README.md) · Next: [More Problems on Hashing](../04-more-problems-on-hashing/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)';

function next(markdown) {
  const store = createStash();
  return restore(renderNext(markdown, store), store);
}

test('the line of links is read as a previous lecture, a next one and a track', () => {
  const parts = parseNext(LINE);
  assert.deepEqual(parts.prev, { label: 'Previous', title: 'Problem Solving Session', href: '../02-problem-solving-session/README.md', note: '' });
  assert.deepEqual(parts.next, { label: 'Next', title: 'More Problems on Hashing', href: '../04-more-problems-on-hashing/README.md', note: '' });
  assert.deepEqual(parts.track, { label: 'Track overview', title: 'Track: Problem Solving Foundations 2', href: '../README.md', note: '' });
});

test('the lines the program really has: no track, no next (the last lecture of a track), a "Back to", a note after a link, and a Next that ends in a full stop', () => {
  const noTrack = parseNext('Previous: [A](../a/README.md) · Next: [B](../b/README.md)');
  assert.ok(noTrack.prev && noTrack.next && !noTrack.track);
  const last = parseNext('Previous: [A](../a/README.md) · Track overview: [T](../README.md)');
  assert.ok(last.prev && !last.next && last.track);
  const back = parseNext('Previous: [Testing](../19/README.md) · Back to: [Python Interview Track](../README.md)');
  assert.equal(back.track.label, 'Back to');
  assert.equal(back.track.title, 'Python Interview Track');
  const note = parseNext('Previous: [High-Level Design: The Basics](../02/README.md) · Next: [Introduction to Problem Solving](../../02/01/README.md), the first lecture of track 02 · Track overview: [Track: Introduction](../README.md)');
  assert.equal(note.next.title, 'Introduction to Problem Solving');
  assert.equal(note.next.note, 'the first lecture of track 02');
  assert.equal(note.track.title, 'Track: Introduction');
  const stop = parseNext('Next: [Lists, tuples and sets](../02-lists-tuples-and-sets/README.md).');
  assert.equal(stop.next.title, 'Lists, tuples and sets');
  assert.equal(stop.next.note, '', 'the full stop that ends the sentence is not a note');
});

test('a paragraph that is not this line is not read as it: other words, a part with no link, a part twice, only a track', () => {
  assert.equal(parseNext('The next lecture is coming soon.'), null);
  assert.equal(parseNext('Previous: [A](../a/README.md) · Next: coming soon'), null, 'one part with no link');
  assert.equal(parseNext('Next: [A](../a/README.md) · Next: [B](../b/README.md)'), null, 'a part twice');
  assert.equal(parseNext('Track overview: [T](../README.md)'), null, 'a track alone has nothing to go to');
  assert.equal(parseNext(''), null);
});

test('the block has a card for each lecture, the next one marked as such, and a bar for the track, all as real links', () => {
  const html = nextHtml(parseNext(LINE));
  assert.match(html, /^<nav class="lec-next" aria-label="Previous and next">/);
  assert.match(html, /<a class="lec-next__card lec-next__card--prev" href="..\/02-problem-solving-session\/README.md" rel="prev">/);
  assert.match(html, /<a class="lec-next__card lec-next__card--next" href="..\/04-more-problems-on-hashing\/README.md" rel="next">/);
  assert.match(html, /<span class="lec-next__title">Problem Solving Session<\/span>/);
  assert.match(html, /<span class="lec-next__title">More Problems on Hashing<\/span>/);
  assert.match(html, /<a class="lec-next__track" href="..\/README.md"><span class="lec-next__dir"><span class="lec-next__arrow" aria-hidden="true">↑<\/span> Track overview<\/span><span class="lec-next__where">Track: Problem Solving Foundations 2<\/span><\/a>/);
  assert.equal((html.match(/<a /g) || []).length, 3);
  assert.match(html, /<span class="lec-next__arrow" aria-hidden="true">←<\/span> Previous/, 'the arrows are decoration: the words say it');
  assert.match(html, /Next <span class="lec-next__arrow" aria-hidden="true">→<\/span>/);
});

test('a first lecture has only a next card, a last one only a previous card, and a note is shown under its link', () => {
  const first = nextHtml(parseNext('Next: [B](../b/README.md) · Track overview: [T](../README.md)'));
  assert.doesNotMatch(first, /card--prev/);
  assert.match(first, /card--next/);
  const last = nextHtml(parseNext('Previous: [A](../a/README.md) · Track overview: [T](../README.md)'));
  assert.match(last, /card--prev/);
  assert.doesNotMatch(last, /card--next/);
  const note = nextHtml(parseNext('Previous: [A](../a/README.md) · Next: [B](../b/README.md), the first lecture of track 02'));
  assert.match(note, /<span class="lec-next__note">the first lecture of track 02<\/span>/);
});

test('what a title or a path holds is escaped, so a line cannot put markup in the page', () => {
  const html = nextHtml(parseNext('Previous: [A <b>&</b> "C"](../a"onmouseover="x/README.md) · Next: [B](../b/README.md)'));
  assert.doesNotMatch(html, /<b>/);
  assert.match(html, /A &lt;b&gt;&amp;&lt;\/b&gt; &quot;C&quot;/);
  assert.doesNotMatch(html, /href="..\/a"onmouseover/, 'a quote in a path does not end the attribute');
});

test('the line becomes the block wherever it stands as a paragraph of its own: under "## Next", after a rule, and alone; the heading and the rule stay', () => {
  const under = next(`# Title\n\n## Next\n\n${LINE}\n`);
  assert.equal((under.match(/<nav class="lec-next"/g) || []).length, 1);
  assert.match(under, /## Next\n\n\n\n<div data-html-slot|## Next\n\n[\s\S]*<nav class="lec-next"/, 'the heading is kept');
  const afterRule = next(`Some text.\n\n---\n\n${LINE}\n`);
  assert.match(afterRule, /---\n\n[\s\S]*<nav class="lec-next"/, 'the rule is kept, then the block');
  const alone = next('Next: [Lists](../02/README.md).\n');
  assert.match(alone, /<nav class="lec-next"[\s\S]*Lists/);
});

test('text that is not a paragraph of its own is left alone: inside a paragraph, a list item, a quote, a code sample; and a paragraph that says something else under "## Next"', () => {
  const inside = `Some words\n${LINE}\n`;
  assert.equal(next(inside), inside, 'no empty line before it: part of a paragraph');
  const item = `- ${LINE}\n`;
  assert.equal(next(item), item);
  const quote = `> ${LINE}\n`;
  assert.equal(next(quote), quote);
  const fenced = `## Next\n\n\`\`\`\n${LINE}\n\`\`\`\n`;
  assert.equal(next(fenced), fenced, 'a code sample is not a lecture');
  const other = '## Next\n\nTry the practice problems next.\n';
  assert.equal(next(other), other);
  const half = 'Previous: [A](../a/README.md) · Next: coming soon\n';
  assert.equal(next(half), half, 'a line that does not read right is left as the author wrote it');
  assert.equal(next('## Next\n'), '## Next\n');
});

test('the whole page: the line comes out of the markdown the lectures are written in as the block, with its links, after the heading', () => {
  const html = renderMarkdownDoc(`# Title\n\n## Next\n\n${LINE}\n`);
  assert.match(html, /<h2[^>]*>Next<\/h2>\s*<nav class="lec-next"/);
  assert.match(html, /<a class="lec-next__card lec-next__card--next" href="..\/04-more-problems-on-hashing\/README.md" rel="next">/);
  assert.doesNotMatch(html, /Previous: <a/, 'the plain line is gone');
  const stub = renderMarkdownDoc(`# Stub\n\n---\n\n${LINE}\n`);
  assert.match(stub, /<hr>\s*<nav class="lec-next"/, 'a page that is not written yet gets the block after its rule');
});

test('a code sample of four backticks with three inside it is one sample, so the line after it is still found, and a line inside it is left alone', () => {
  const doc = `Intro.\n\n\`\`\`\`markdown\n\`\`\`python\nprint(1)\n\`\`\`\n${LINE}\n\`\`\`\`\n\n---\n\n${LINE}\n`;
  const html = next(doc);
  assert.equal((html.match(/<nav class="lec-next"/g) || []).length, 1, 'only the line after the sample');
  assert.equal((html.match(/Previous: \[Problem Solving Session\]/g) || []).length, 1, 'the copy inside the sample is still the plain text it was');
});

// ---- the sentence form: what most lessons end with, as it is written in the content

test('a sentence that names the next lesson becomes a next card: the link is the title, what the author says around it is the note', () => {
  const lead = parseSentence('Continue with [Lesson 08: Latency](../08-latency/README.md) to break latency down into network, queueing, processing, and I/O components.');
  assert.deepEqual(lead.next, { label: 'Next', title: 'Lesson 08: Latency', href: '../08-latency/README.md', note: 'To break latency down into network, queueing, processing, and I/O components.' });
  assert.equal(lead.prev, undefined, 'the previous lesson comes from the curriculum, not from the sentence');
  const colon = parseSentence('Continue with [Lesson 02: Partial Failures](../02-partial-failures/README.md): why a slow node is worse than a dead one.');
  assert.equal(colon.next.note, 'Why a slow node is worse than a dead one.');
  const comes = parseSentence('Next comes [lesson 7, the TCP/IP model in action](../07-what-happens-when-you-type-a-url/README.md): everything that happens when you type a URL.');
  assert.equal(comes.next.title, 'lesson 7, the TCP/IP model in action');
  assert.equal(comes.next.note, 'Everything that happens when you type a URL.');
  const dash = parseSentence('Continue to [04-billing-plans-and-usage-metering](../04-billing-plans-and-usage-metering/README.md) — now that a tenant can sign up, you meter what they use.');
  assert.equal(dash.next.title, 'Billing plans and usage metering', 'a folder name is written as words');
  assert.equal(dash.next.note, 'Now that a tenant can sign up, you meter what they use.');
  const bold = parseSentence('Continue to **[01-discriminative-vs-generative-models](../01/README.md)** to explore the distinctions between the two.');
  assert.equal(bold.next.title, 'Discriminative vs generative models');
  assert.equal(bold.next.note, 'To explore the distinctions between the two.');
});

test('a bare link is a next card with no note, an author\'s dash after the link starts the note, and a word wrapped at its hyphen is one word again', () => {
  const bare = parseSentence('[Module 11: Rotary Position Embeddings (RoPE)](../11-rotary-position-embeddings/README.md)');
  assert.equal(bare.next.title, 'Module 11: Rotary Position Embeddings (RoPE)');
  assert.equal(bare.next.note, '');
  const wrapped = parseSentence('[07-websockets](../07-websockets/README.md) — webhooks push events server-to-\nbrowser in real time, and that is this lesson.');
  assert.equal(wrapped.next.note, 'Webhooks push events server-to-browser in real time, and that is this lesson.');
  const path = parseSentence('[../../07-search-with-elasticsearch/README.md](../../07-search-with-elasticsearch/README.md) — you can now move slow work off the request path.');
  assert.equal(path.next.title, 'Search with elasticsearch', 'a link whose text is a path is named by its folder');
  const stop = parseSentence('Continue with [Lesson 06: Lamport Clocks](../06-lamport-clocks/README.md).');
  assert.equal(stop.next.note, '', 'a lead-in and a full stop say nothing');
});

test('a track link beside the next lesson is the bar, in the same paragraph or in a paragraph of its own', () => {
  const same = parseSentence('Next: [Lesson 03: gRPC & Protocol Buffers](../03-grpc/README.md). Track: [API Design overview](../README.md).');
  assert.equal(same.next.title, 'Lesson 03: gRPC & Protocol Buffers');
  assert.equal(same.next.note, '');
  assert.deepEqual(same.track, { label: 'Track overview', title: 'API Design overview', href: '../README.md', note: '' });
  const apart = parseSentence('Next lesson: [LFU vs LRU](../07/README.md)\n\nTrack overview: [Performance & Traffic](../README.md)');
  assert.equal(apart.next.title, 'LFU vs LRU');
  assert.equal(apart.track.title, 'Performance & Traffic');
});

test('a section that is not "the next lesson, and perhaps the track" is left as the author wrote it', () => {
  assert.equal(parseSentence('Try the practice problems next.'), null, 'no link');
  assert.equal(parseSentence('Read [the spec](https://example.com/spec).'), null, 'a web address is not a lesson');
  assert.equal(parseSentence('Go to [the practice center](/practice/).'), null, 'nor is a place from the root of the site');
  assert.equal(parseSentence('[Back to the track index](../README.md)'), null, 'the track is never the next lesson');
  assert.equal(parseSentence('Continue with [A](../a/README.md), then [B](../b/README.md).'), null, 'two lessons: which is next?');
  assert.equal(parseSentence('Continue with [A](../a/README.md) and see [the cheat sheet](../cheat/README.md).'), null, 'a second link that is not the track would be lost');
  assert.equal(parseSentence('One thing.\n\nAnother.\n\nContinue with [A](../a/README.md).'), null, 'three paragraphs: more than a pointer');
  assert.equal(parseSentence('Congratulations!\n\n[Back to the track index](../README.md)'), null);
  assert.equal(parseSentence('Previous: [A](../a/README.md) · Next: [B](../b/README.md)'), null, 'the one-line form has its own reader');
});

test('the whole page: under "## Next" the sentence comes out as the block with the next card, the heading stays, and other sections of the page are not touched', () => {
  const html = renderMarkdownDoc('# T\n\n## Intro\n\nContinue with [X](../x/README.md) is just prose here.\n\n## Next\n\nContinue with [Lesson 08: Latency](../08-latency/README.md) to see why.\n\n## After\n\nMore.\n');
  assert.equal((html.match(/<nav class="lec-next"/g) || []).length, 1);
  assert.match(html, /<h2[^>]*>Next<\/h2>\s*<nav class="lec-next"[^>]*><a class="lec-next__card lec-next__card--next" href="..\/08-latency\/README.md" rel="next">/);
  assert.match(html, /<span class="lec-next__note">To see why\.<\/span>/);
  assert.match(html, /<a href="..\/x\/README.md">X<\/a> is just prose here/, 'a sentence with a link under another heading is prose');
  assert.match(html, /<h2[^>]*>After<\/h2>\s*<p>More\.<\/p>/, 'the section after it is intact');
});
