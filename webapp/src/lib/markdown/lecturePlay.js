import { stash } from './htmlStash.js';
import { PLAYS, isPlay } from '../play/registry.js';
import { BLURBS } from '../play/blurbs.js';

// An interactive piece inside a lecture: a line of its own, `<!-- play: bit-toggler -->`, between two paragraphs. The browser fills the frame in
// (lib/play/mount.js); until then, and for a crawler, a reader without scripts and the PDF-less view, the frame holds a caption and a sentence that says what the
// piece is. The marker is an HTML comment, so on GitHub a lecture reads exactly as it did: the piece is something this site adds. A marker that names no piece of
// lib/play/registry.js, or sits inside a code sample, is left alone.
const MARKER = /^<!--\s*play:\s*([a-z0-9-]+)\s*-->\s*$/;
const FENCE = /^(`{3,}|~{3,})/;
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The sentence is for readers who never get the piece. A page that runs the browser bundle has scripts, so it will: there __BUILD_TIME__ is a constant, the test below is
// settled at build time and BLURBS is left out of the bundle (about 65 bytes of the first page per piece). Plain Node (the pre-render step, the tests) has no such constant
// and keeps the sentence, so the page a crawler gets is the same as before.
const IN_BUNDLE = typeof __BUILD_TIME__ !== 'undefined';

/** The frame of a piece as the page first has it: the caption, and the sentence the piece's script replaces. */
export function playHtml(name) {
  const { kind, title } = PLAYS[name];
  const sentence = IN_BUNDLE ? '' : `<p class="lec-play__fallback">${escape(BLURBS[name])} This is interactive and needs JavaScript.</p>`;
  return `<figure class="lec-play" data-play="${name}" role="group" aria-label="${escape(title)}">`
    + `<figcaption class="lec-play__cap"><span class="lec-play__kind">${escape(kind)}</span><span class="lec-play__title">${escape(title)}</span></figcaption>`
    + `<div class="lec-play__body">${sentence}</div>`
    + '</figure>';
}

/** Replaces each marker with the frame of its piece. Runs before marked sees the document, like renderHero. */
export function renderPlays(md, store) {
  const lines = md.split('\n');
  const out = [];
  let fenceChar = null;
  for (const line of lines) {
    const fence = line.match(FENCE);
    if (fence) {
      if (!fenceChar) fenceChar = fence[1][0];
      else if (fenceChar === fence[1][0]) fenceChar = null;
    }
    const marker = !fenceChar && MARKER.exec(line);
    if (marker && isPlay(marker[1])) out.push(stash(store, playHtml(marker[1])));
    else out.push(line);
  }
  return out.join('\n');
}
