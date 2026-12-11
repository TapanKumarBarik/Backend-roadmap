// The one-or-two-sentence description a search result shows under a page's title, taken from the module's own text.
//
// A module's key idea comes first when it has one (the `> [!key]` block is, by the module recipe, the one sentence the
// rest of the module follows from), then its paragraphs in order. What is passed over, because a search result that shows
// it tells the reader nothing:
//   - a paragraph that is a look back ("Module 06 gave you the HTTP caching contract...", "In track 04 you learned..."),
//   - a line of metadata ("Estimated Reading Time: 40 minutes. Target Audience: ...", "Difficulty: Intermediate | ..."),
//   - a heading that was written as a paragraph (no sentence ends it),
//   - and the label in front of a sentence ("The Golden Rule:", "In one line:", "Goal:"), which is dropped while the sentence stays.
// No two pages may end up with the same description (the capstone modules share their opening).
//
// A description is whole sentences when they fit, and reaches for two when the first is short. A sentence that is too long is cut at a
// clause (a comma, a semicolon, a dash), which still reads as a complete thought; only when no clause boundary is near is it cut at a word,
// with an ellipsis.

import { SEO_LIMITS } from '../../webapp/src/lib/siteContent/seo.js';

// Inline markup (code, bold, a link) is part of the sentence, so it leaves no space behind; any other tag is a break.
const INLINE_TAG = /<\/?(?:code|strong|b|em|i|a|span|sup|sub|mark|kbd|abbr|small|u)\b[^>]*>/g;

export const textOf = (html) => html
  .replace(INLINE_TAG, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').replace(/ ([,.;:!?)\]])/g, '$1').replace(/([([]) /g, '$1').trim();

// The same range an editor's override must keep to (content/seo.json, webapp/src/lib/siteContent/seo.js).
const MIN_LENGTH = SEO_LIMITS.descriptionMin;
const MAX_LENGTH = SEO_LIMITS.descriptionMax;
// What a description should reach to say something: shorter ones are joined to the next sentence, or ranked below a fuller one.
export const GOOD_LENGTH = 90;
// The shortest paragraph worth keeping: it is joined to the next one before it counts as a description (MIN_LENGTH).
const SHORTEST = 25;
// How many candidates are looked through for the best one.
const LOOKAHEAD = 4;

// The ways a sentence points back at the rest of the course instead of saying what this page is about.
const LOOKS_BACK = new RegExp(`^(?:${[
  '(?:module|track|lesson|part)\\s+\\d+', // "Module 06 gave you", "Track 04 ended"
  'by the end of (?:module|track)\\s+\\d+',
  'in (?:module|track|lesson)s?\\s+\\d+', // "In module 00 you traced", "In track 6 module 05 you enabled"
  'in the (?:last|previous|earlier)\\b',
  'you are (?:now )?(?:in|on|at) (?:module|track|lesson)', // "You are in Track 05, GPUs & GenAI Hardware."
  'this is the (?:first|second|third|last|final|next) (?:module|lesson) of\\b',
  'you already (?:know|met|saw|have|built|learned)',
  'where this sits',
  'prerequisites?\\b',
  'before you (?:start|begin)',
  'last (?:module|time)',
  'so far\\b',
  'earlier (?:modules|tracks|lessons)\\b',
  'this (?:module|track) picks up',
  'recap\\b'
].join('|')})`, 'i');

// A line of metadata is not a description: how long the lesson takes, who it is for, how hard it is, where it sits in a track.
const METADATA = /(?:estimated (?:reading |study )?time|reading time|time to complete|time required|target audience|audience\s*:|difficulty\s*:|hands-on\s*:|level\s*:|duration\s*:|prerequisites?\s*:|track\s*:?\s*\d+|part \d+ of \d+|lecture \d+ of \d+)/i;

// "🎯 Goal: Install, update..." and "The Golden Rule of Tenant Resolution: Resolve...": the emoji and the label are formatting; the sentence after them is the description.
const LABELS = 'goal|in short|tl;?dr|in one (?:line|sentence)|(?:the )?golden rule(?: of [^:]{1,60})?|key (?:idea|takeaway)|rule of thumb|bottom line|the idea|takeaway|the short version|the one rule';
const LEADING_LABEL = new RegExp(`^[\\p{Extended_Pictographic}️‍\\s]*(?:(?:${LABELS})\\s*:\\s*)?`, 'iu');

// A look back is usually one sentence and the next one says what this page is about, so only the opening
// sentences that look back are dropped, not the whole paragraph.
const SENTENCE_BREAK = /(?<=[.!?])\s+(?=[A-Z"'“(])/;
function withoutLookBack(text) {
  const sentences = text.split(SENTENCE_BREAK);
  const first = sentences.findIndex((s) => !LOOKS_BACK.test(s));
  return first < 0 ? '' : sentences.slice(first).join(' ');
}

const capitalised = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const balanced = (text) => (text.match(/\(/g) || []).length === (text.match(/\)/g) || []).length && (text.match(/"/g) || []).length % 2 === 0;

// A text that is too long, cut at the last clause that still leaves a reading of GOOD_LENGTH or more: "A recursive function has a base case
// that answers directly and a recursive case that calls itself on a smaller input." Null when no clause boundary is near enough.
function clauseCut(text) {
  const head = text.slice(0, MAX_LENGTH);
  let best = -1;
  for (const m of head.matchAll(/(?:[;,:]| [—–-])(?=\s)/g)) {
    if (m.index < GOOD_LENGTH - 20 || m.index > MAX_LENGTH - 2) continue;
    if (balanced(text.slice(0, m.index))) best = m.index;
  }
  if (best < 0) return null;
  return text.slice(0, best).replace(/[\s,;:—–-]+$/, '') + '.';
}

// Last resort: a word boundary and an ellipsis.
const wordCut = (text) => text.slice(0, MAX_LENGTH - 3).replace(/\s+\S*$/, '') + '…';
const cut = (text) => clauseCut(text) || wordCut(text);

// As many whole sentences as fit; a first sentence that is too long is cut at a clause. A closing sentence that ends in a colon
// introduces a list that is not in the description, so it is left out.
export function snippet(text) {
  const sentences = text.split(SENTENCE_BREAK);
  while (sentences.length > 1 && sentences.at(-1).endsWith(':')) sentences.pop();
  const all = sentences.join(' ');
  if (all.length <= MAX_LENGTH) return all;
  let whole = '';
  for (const sentence of sentences) {
    const next = whole ? `${whole} ${sentence}` : sentence;
    if (next.length > MAX_LENGTH) break;
    whole = next;
  }
  return whole.length >= MIN_LENGTH ? whole : cut(all);
}

// A paragraph that opens with a bold line and a line break ("<strong>The Golden Rule of Injection Defense</strong><br>Injection only...") has a
// heading in it, not a sentence: the bold line is dropped.
const BOLD_LABEL_LINE = /^\s*<(strong|b|em)>[^<]{1,90}<\/\1>\s*<br\s*\/?>\s*/i;
const paragraphsOf = (html) => [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1].replace(BOLD_LABEL_LINE, '')));
const KEY_BLOCK = /<div class="cblock cblock-key">[\s\S]*?<div class="cblock-b">([\s\S]*?)<\/div><\/div>/g;

// A paragraph that can start or continue a description, as text; '' when it cannot (metadata, a heading, a look back, too short).
function usable(paragraph) {
  const text = withoutLookBack(paragraph.replace(LEADING_LABEL, ''));
  if (text.length < SHORTEST || METADATA.test(text.slice(0, 90)) || (text.match(/ · /g) || []).length >= 2) return '';
  if (!/[.!?]["')\]”]*$/.test(text)) return ''; // no sentence ends it: a heading written as a paragraph
  if (/\\[a-zA-Z]{2,}|\$/.test(text)) return ''; // a formula, not a sentence
  return capitalised(text);
}

// Every description the page's text offers, best first: the key idea, then the paragraphs in order. A paragraph whose first sentences are
// short is joined to the paragraph after it, so a description says more than one clipped sentence.
export function descriptionCandidates(html) {
  const keyIdeas = [...html.matchAll(KEY_BLOCK)].flatMap((m) => paragraphsOf(m[1]));
  const texts = [...keyIdeas, ...paragraphsOf(html)].map(usable);
  const found = [];
  texts.forEach((text, i) => {
    if (!text) return;
    let candidate = snippet(text);
    if (candidate.length < GOOD_LENGTH) {
      const next = texts.slice(i + 1).find(Boolean);
      if (next && candidate !== next) {
        const joined = snippet(`${candidate} ${next}`);
        if (joined.length > candidate.length && !joined.endsWith('…')) candidate = joined;
      }
    }
    if (candidate.length < MIN_LENGTH || candidate.endsWith(':') || found.includes(candidate)) return;
    found.push(candidate);
  });
  return found;
}

// What a video says about itself (its description's first paragraph), for a page that is that video and little else.
export const videoCandidates = (videos) => videos.map((v) => v.summary).filter(Boolean).map((summary) => snippet(summary));

// How good a description is, for choosing between candidates: full reach and no word cut count most.
const score = (c) => (c.endsWith('…') ? 0 : 2) + (c.length >= GOOD_LENGTH ? 2 : c.length >= 70 ? 1 : 0);

// The best candidate no other page has taken (the earliest of equals), else the fallback. `taken` is the set of descriptions already used.
// Start it with the descriptions an editor wrote by hand (descriptionsTaken in webapp/src/lib/siteContent/seo.js): an override counts as
// taken, so no generated one repeats it. `suffix`, when given, is added to a description that is still short (the course it belongs to).
export function pickDescription(candidates, taken, fallback, suffix = '') {
  const free = candidates.filter((c) => !taken.has(c)).slice(0, LOOKAHEAD);
  let choice = free.reduce((best, c) => (best === undefined || score(c) > score(best) ? c : best), undefined);
  if (!choice) return fallback;
  if (choice.length < GOOD_LENGTH && suffix && `${choice} ${suffix}`.length <= MAX_LENGTH && !taken.has(`${choice} ${suffix}`)) choice = `${choice} ${suffix}`;
  taken.add(choice);
  return choice;
}

/**
 * What a track's page says about itself, built from the lessons in it (a track's own README is a table of contents and a pointer to the
 * next track, which makes a poor description): "14 lessons covering System Overview and Request Flow, HTTP Headers, Status Codes and more."
 * @param {string[]} titles   the lessons' titles, in order
 * @param {number} [reach]    the longest the sentence may be
 * @returns {string | null}   null for a track with no lessons
 */
export function courseCandidate(titles, reach = 124) {
  const names = titles.map((t) => String(t).split(/\s[—–]\s|:\s/)[0].trim()).filter(Boolean);
  if (!names.length) return null;
  const count = `${names.length} ${names.length === 1 ? 'lesson' : 'lessons'}`;
  for (let shown = Math.min(names.length, 5); shown >= 1; shown--) {
    const list = names.slice(0, shown);
    const more = names.length > shown;
    const text = more
      ? `${count} covering ${list.join(', ')} and more.`
      : `${count} covering ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]}.`;
    if (text.length <= reach) return text;
  }
  return `${count} on one topic.`;
}
