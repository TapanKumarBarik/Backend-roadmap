import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdownDoc } from './markdown.js';
import { renderPlays, playHtml } from './lecturePlay.js';
import { createStash, restore } from './htmlStash.js';
import { PLAYS, isPlay } from '../play/registry.js';
import { BLURBS } from '../play/blurbs.js';

function plays(markdown) {
  const store = createStash();
  return restore(renderPlays(markdown, store), store);
}

test('a marker on a line of its own becomes the frame of its piece: a caption, and the sentence a reader without scripts sees', () => {
  const html = plays('Some text.\n\n<!-- play: bit-toggler -->\n\nMore text.\n');
  assert.match(html, /<figure class="lec-play" data-play="bit-toggler" role="group" aria-label="Bit toggler">/);
  assert.match(html, /<span class="lec-play__kind">Playground<\/span><span class="lec-play__title">Bit toggler<\/span>/);
  assert.match(html, /<p class="lec-play__fallback">[^<]+ This is interactive and needs JavaScript\.<\/p>/);
  assert.doesNotMatch(html, /play: bit-toggler/, 'the marker itself is gone');
  assert.match(html, /Some text\.[\s\S]*More text\./, 'the text around it is untouched');
});

test('a marker that names no piece, or sits inside a code sample, is left alone', () => {
  for (const name of ['nothing', 'constructor', 'toString', '__proto__']) {
    const text = `Before.\n\n<!-- play: ${name} -->\n\nAfter.\n`;
    assert.equal(plays(text), text, `${name} is not a piece`);
  }
  const inCode = '```md\n<!-- play: doors -->\n```\n\n````md\n<!-- play: josephus -->\n````\n';
  assert.equal(plays(inCode), inCode, 'a lecture that shows the marker in a code sample keeps it');
  const inline = 'Write <!-- play: doors --> to embed it.\n';
  assert.equal(plays(inline), inline, 'a marker in the middle of a line is not a marker');
});

test('every piece in the registry has a kind, a title and a sentence, and draws a frame that carries its own name', () => {
  assert.ok(Object.keys(PLAYS).length >= 6);
  for (const [name, play] of Object.entries(PLAYS)) {
    assert.ok(isPlay(name));
    assert.ok(['Playground', 'Step through'].includes(play.kind), `${name} has a kind`);
    assert.ok(play.title.length > 3 && BLURBS[name].length > 40, `${name} says what it is`);
    assert.match(playHtml(name), new RegExp(`data-play="${name}"`));
    // plain Node is the crawler's view (the pre-render step): the frame keeps the sentence there, and only the browser bundle leaves it out
    assert.ok(playHtml(name).includes(BLURBS[name].replace(/</g, '&lt;')) && playHtml(name).includes('needs JavaScript'), `${name}: the pre-rendered frame says what the piece is`);
  }
  assert.equal(isPlay('constructor'), false);
  assert.equal(isPlay('toString'), false);
});

test('in a whole lecture the frame comes out as one figure, not torn by the markdown around it', () => {
  const lecture = '# A lecture\n\n## Bits\n\nIntro.\n\n<!-- play: xor-cancel -->\n\n````carousel\n\n```python\nprint(1)\n```\n\n````\n\nAfter.\n';
  const html = renderMarkdownDoc(lecture);
  assert.equal((html.match(/<figure class="lec-play"/g) || []).length, 1);
  assert.equal((html.match(/<\/figure>/g) || []).length, 1);
  assert.doesNotMatch(html, /data-html-slot/, 'no placeholder is left behind');
  assert.doesNotMatch(html, /<p>\s*<figure/, 'a figure is not wrapped in a paragraph');
});
