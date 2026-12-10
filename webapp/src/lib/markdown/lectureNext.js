import { stash } from './htmlStash.js';

// The end of a lecture or a lesson says where to go next, and this page draws it the same way everywhere: two cards (the previous lesson, and the next one, stronger) and a bar for the track
// (styles/lecture-next.css). The authors write it in two forms, and both are read here, in the markdown, before the page is parsed:
//
//  1. one line of links, which a lecture of the SDE program or a low-level design lesson ends with, under "## Next" or after a rule:
//       Previous: [Problem Solving Session](../02-problem-solving-session/README.md) · Next: [More Problems on Hashing](../04-more-problems-on-hashing/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)
//  2. a sentence under "## Next" that names the next lesson, which most of the other lessons end with:
//       Continue with [Lesson 08: Latency](../08-latency/README.md) to break latency down into network, queueing, processing and I/O components.
//     The link is the next card, what the author says around it is the card's note, and a track link beside it is the bar.
//
// On GitHub, in the PDF builder and in every script that reads the lesson it stays the text it was. Left alone: anything that is not one of these (a section that says something else, one with links
// that are neither the next lesson nor the track, the end of a capstone that points back to the track index), and anything inside a code fence. The links are written the way the lesson writes them
// (relative paths to a README.md): the page rewrites them afterwards, as it does for every other link of a lesson (rewriteLinks.js).
const HEADING = /^##\s+Next\s*$/;
const ANY_HEADING = /^#{1,6}\s/;
const START = /^(?:Previous|Next): \[/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
// "Previous: [Title](path)" and, after the link, whatever else the author said ("Next: [Title](path), the first lecture of track 02")
const PART = /^(Previous|Next|Track overview|Back to):\s*\[([^\]]+)\]\(([^)\s]+)\)(.*)$/;
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** @typedef {{ label: string, title: string, href: string, note: string }} Part */
/** @typedef {{ prev?: Part, next?: Part, track?: Part }} Parts */

/**
 * The parts of the one-line form: `{ prev, next, track }`, each `{ label, title, href, note }`, or null when the paragraph is not this line (any part that does not read "Label: [title](path)" makes it not this line).
 * @param {string} paragraph
 * @returns {Parts | null}
 */
export function parseNext(paragraph) {
  /** @type {Parts} */
  const parts = {};
  for (const piece of paragraph.replace(/\s+/g, ' ').trim().split(' · ')) {
    const m = PART.exec(piece.trim());
    // a note after the link that holds another link is a sentence with two links, which the sentence form reads
    if (!m || /\]\(/.test(m[4])) return null;
    /** @type {'prev' | 'next' | 'track'} */
    const key = m[1] === 'Previous' ? 'prev' : m[1] === 'Next' ? 'next' : 'track';
    if (parts[key]) return null;
    // what the author added after the link ("the first lecture of track 02"), without the comma before it or the full stop that ends the line
    const note = m[4].replace(/^[\s,;:]+/, '').replace(/[\s.]+$/, '').trim();
    parts[key] = { label: m[1], title: m[2].trim(), href: m[3], note };
  }
  return parts.prev || parts.next ? parts : null;
}

// ---- the sentence form

/** A link to another lesson: a relative path, not a web address, a place on this page or a path from the site's root. */
const isLesson = (href) => !/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(href);
/** A link to the track: the README of a folder above the lesson. It is never the next lesson, so a section that only points back to the track is left as it is. */
const isTrack = (link) => /^(?:\.\.\/)+README\.md$/i.test(link.href);
/** The words an author puts in front of the link ("Continue with", "Next comes", "Next up:") and says nothing by. */
const LEAD_IN = /^\s*(?:(?:next(?:\s+(?:lesson|up|comes|step))?|up\s+next|continue\s+(?:with|to|on\s+to)|on\s+to|onward\s+to|move\s+on\s+to|proceed\s+to)\b\s*[:→>–—-]*\s*)+/i;

/** A title as a reader would say it: no emphasis, no colon at the end, and a folder name ("04-billing-plans") written as words ("Billing plans"). */
function titleOf(text) {
  let plain = text.replace(/[*_`]/g, '').replace(/[\s:]+$/, '').trim();
  // a link whose text is the path itself ("../../07-search/README.md") is named by the folder it leads to
  if (!/\s/.test(plain) && (/\//.test(plain) || /\.md$/i.test(plain))) plain = plain.replace(/\/?README\.md$/i, '').split('/').filter((part) => part && part !== '..').pop() || plain;
  if (/^\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(plain)) {
    const words = plain.replace(/^\d+-/, '').replace(/-/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return plain;
}

/**
 * The next lesson, and perhaps a track, from the sentence under "## Next", or null when the section is not that (more than two paragraphs, a link that is neither the next lesson nor the track, no link at all).
 * @param {string} body
 * @returns {Parts | null}
 */
export function parseSentence(body) {
  const paragraphs = body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  // the one-line form has its reader; a paragraph that begins "Next: [" but is not that line ("Next: [Lesson 03](...). Track: [API Design](../README.md).") is a sentence
  if (!paragraphs.length || paragraphs.length > 2 || parseNext(paragraphs[0])) return null;
  /** @type {Array<{ at: number, text: string, href: string, raw: string }>} */
  const links = [];
  paragraphs.forEach((paragraph, at) => {
    for (const m of paragraph.matchAll(LINK)) if (isLesson(m[2])) links.push({ at, text: m[1], href: m[2], raw: m[0] });
  });
  if (!links.length || links.length > 2 || links[0].at !== 0) return null;
  const [first, other] = links;
  if (isTrack(first) || (other && !isTrack(other))) return null;
  // a second paragraph is allowed only to name the track ("Track overview: [API Design](../README.md)")
  if (paragraphs[1]) {
    if (!other || other.at !== 1 || paragraphs[1].replace(other.raw, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().length > 24) return null;
  }

  // a word the author wrapped at its hyphen ("server-to-" and, on the next line, "browser") is one word again
  let note = paragraphs[0].replace(/-\n\s*/g, '-').replace(/\s+/g, ' ');
  if (other && other.at === 0) {
    // the track link, with the words that introduce it ("Track: ", "Track overview: ", "See the track overview "), and the full stop after it
    const escaped = other.raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    note = note.replace(new RegExp(`(?:\\b(?:see\\s+)?(?:the\\s+)?(?:track(?:\\s+overview)?|back\\s+to)\\s*:?\\s*)?${escaped}\\.?`, 'i'), ' ');
  }
  note = note.replace(first.raw, '').replace(/\*{1,2}\*{1,2}/g, '').replace(//g, ' ');
  note = note.replace(LINK, '$1').replace(/[*`]/g, '').replace(/\s+/g, ' ');
  note = note.replace(LEAD_IN, '').replace(/^[\s:–—.,;-]+/, '').replace(/[\s:;,–—-]+$/, '').trim();
  note = note.length < 8 ? '' : note.charAt(0).toUpperCase() + note.slice(1);

  /** @type {Parts} */
  const parts = { next: { label: 'Next', title: titleOf(first.text), href: first.href, note } };
  if (other) parts.track = { label: 'Track overview', title: titleOf(other.text), href: other.href, note: '' };
  return parts.next.title ? parts : null;
}

// ---- the block

/**
 * One card of the block.
 * @param {{ title: string, href: string, note?: string }} part
 * @param {'prev' | 'next'} which
 */
export function cardHtml(part, which) {
  const arrow = `<span class="lec-next__arrow" aria-hidden="true">${which === 'prev' ? '←' : '→'}</span>`;
  const dir = which === 'prev' ? `${arrow} Previous` : `Next ${arrow}`;
  return `<a class="lec-next__card lec-next__card--${which}" href="${escape(part.href)}" rel="${which}">`
    + `<span class="lec-next__dir">${dir}</span><span class="lec-next__title">${escape(part.title)}</span>`
    + (part.note ? `<span class="lec-next__note">${escape(part.note)}</span>` : '') + '</a>';
}

/**
 * The HTML of the block for the parts of a line.
 * @param {Parts} parts
 */
export function nextHtml({ prev, next, track }) {
  return '<nav class="lec-next" aria-label="Previous and next">'
    + (prev ? cardHtml(prev, 'prev') : '')
    + (next ? cardHtml(next, 'next') : '')
    + (track ? `<a class="lec-next__track" href="${escape(track.href)}"><span class="lec-next__dir"><span class="lec-next__arrow" aria-hidden="true">↑</span> ${escape(track.label === 'Back to' ? 'Back to' : 'Track overview')}</span><span class="lec-next__where">${escape(track.title)}</span></a>` : '')
    + '</nav>';
}

/** Replaces each paragraph that is the one-line form, and each "## Next" section that is the sentence form, with the block. Runs before marked sees the document, like renderHero, and never inside a code fence. */
export function renderNext(md, store) {
  const lines = md.split('\n');
  const out = [];
  // a code sample runs from a line of three or more backticks (or tildes) to a line of at least as many of the same kind and nothing after them, so a sample of four with three inside it is one sample
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = FENCE.exec(line);
    if (fence) {
      if (!open) open = { char: fence[1][0], size: fence[1].length };
      else if (fence[1][0] === open.char && fence[1].length >= open.size && !fence[2].trim()) open = null;
    }
    if (open || fence) { out.push(line); continue; }

    if (HEADING.test(line)) {
      out.push(line);
      let end = i + 1;
      while (end < lines.length && !ANY_HEADING.test(lines[end])) end++;
      const parts = parseSentence(lines.slice(i + 1, end).join('\n'));
      if (parts) { out.push(stash(store, nextHtml(parts))); i = end - 1; }
      continue;
    }

    // a paragraph of its own: the line before it is empty (or there is none)
    if (!START.test(line) || (i > 0 && lines[i - 1].trim())) { out.push(line); continue; }
    let at = i;
    const paragraph = [];
    while (at < lines.length && lines[at].trim()) paragraph.push(lines[at++]);
    const parts = parseNext(paragraph.join(' '));
    if (!parts) { out.push(line); continue; }
    out.push(stash(store, nextHtml(parts)));
    i = at - 1;
  }
  return out.join('\n');
}

/**
 * Gives the block a lesson ends with the neighbours its author did not name: a lesson that says only where to go next still gets its previous card, and one that names only the previous gets the next.
 * The curriculum's own order supplies them, so every lesson with a block has both. `cardHtml` writes the card; the click is the page's own (`data-internal-link`, as for every lesson link).
 * A card the author wrote also takes the title the curriculum gives the lesson it leads to, so a link written as a folder name ("04-billing-plans") reads as the lesson's own title and the same lesson is called
 * the same thing on every page.
 * @param {Element} root
 * @param {{ prev?: { title: string, href: string, path: string } | null, next?: { title: string, href: string, path: string } | null }} neighbours
 * @param {(path: string) => string | undefined} [titleFor] the title of the lesson at a path, when the curriculum has it
 */
export function completeNav(root, { prev, next }, titleFor) {
  const nav = root.querySelector('.lec-next');
  if (!nav) return;
  if (titleFor) {
    for (const card of nav.querySelectorAll('.lec-next__card[data-path]')) {
      const title = titleFor(/** @type {HTMLElement} */ (card).dataset.path || '');
      const where = card.querySelector('.lec-next__title');
      if (title && where) where.textContent = title;
    }
  }
  /** @param {'prev' | 'next'} which @param {{ title: string, href: string, path: string } | null | undefined} part */
  const add = (which, part) => {
    if (!part || nav.querySelector(`.lec-next__card--${which}`)) return;
    const holder = document.createElement('template');
    holder.innerHTML = cardHtml(part, which);
    const card = /** @type {HTMLElement} */ (holder.content.firstElementChild);
    card.dataset.internalLink = 'true';
    card.dataset.path = part.path;
    const before = which === 'next' ? nav.querySelector('.lec-next__card--prev') : null;
    if (before) before.after(card);
    else nav.prepend(card);
  };
  add('prev', prev);
  add('next', next);
}
