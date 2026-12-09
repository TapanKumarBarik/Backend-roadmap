import { parseMarkdown } from './math.js';
import { stash } from './htmlStash.js';
import { HERO_TOPICS, motifSvg } from './lectureMotifs.js';

// The strip that opens a lecture: its number, its topic and the line that says where it sits (track, day, what to know first), beside a small drawing of the
// topic, all in the topic's own colour (styles/lecture-hue.css). A lecture asks for it with a marker on the line above its "**Track ..." line:
//
//   <!-- hero: bits -->
//   **Track 02: Problem Solving Foundations 1 · Lecture 5 of 182 · Day 6** · Prerequisites: ...
//
// The marker is an HTML comment, so on GitHub, in the PDF builder and in every script that reads that line the lecture reads exactly as it did: only this
// page draws the strip. A marker that names no topic of HERO_TOPICS, or that has no paragraph under it, is left alone.
const MARKER = /^<!--\s*hero:\s*([a-z-]+)\s*-->\s*$/;
const FENCE = /^(`{3,}|~{3,})/;
const POSITION = /Lecture (\d+) of (\d+)/;

// "**Track 02: Problem Solving Foundations 1 · Lecture 5 of 182 · Day 6** · Prerequisites: ...": the bold part says where the lecture sits, the rest what to know first.
const LEAD = /^\*\*([^*]+)\*\*\s*(?:·\s*)?([\s\S]*)$/;
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The strip's words: the track as a heading, the day (or whatever else the bold part holds) as chips, and the prerequisites quieter below. */
function whereHtml(paragraph) {
  const lead = LEAD.exec(paragraph.trim());
  if (!lead) return parseMarkdown(paragraph);
  const [track, ...rest] = lead[1].split(' · ').map((part) => part.trim()).filter(Boolean);
  const chips = rest.filter((part) => !POSITION.test(part));
  return `<p class="lec-hero__where"><strong>${escape(track)}</strong>${chips.map((chip) => `<span class="lec-hero__chip">${escape(chip)}</span>`).join('')}</p>`
    + (lead[2].trim() ? `<div class="lec-hero__pre">${parseMarkdown(lead[2].trim())}</div>` : '');
}

/** The HTML of the strip for a topic and the paragraph of markdown under the marker. */
export function heroHtml(topic, paragraph) {
  const place = POSITION.exec(paragraph);
  return `<div class="lec-hero" data-hue="${HERO_TOPICS[topic].hue}">`
    + (place ? `<div class="lec-hero__id"><span class="lec-hero__n">${place[1]}</span><span class="lec-hero__of">of ${place[2]}</span></div>` : '')
    + `<div class="lec-hero__b"><p class="lec-hero__topic">${HERO_TOPICS[topic].label}</p>${whereHtml(paragraph)}</div>`
    + `<div class="lec-hero__art" aria-hidden="true">${motifSvg(topic)}</div>`
    + '</div>';
}

/** Replaces each marker and the paragraph under it with the strip. Runs before marked sees the document, like renderBlocks, and never inside a code fence. */
export function renderHero(md, store) {
  const lines = md.split('\n');
  const out = [];
  let fenceChar = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(FENCE);
    if (fence) {
      if (!fenceChar) fenceChar = fence[1][0];
      else if (fenceChar === fence[1][0]) fenceChar = null;
    }
    const marker = !fenceChar && MARKER.exec(line);
    if (!marker || !Object.hasOwn(HERO_TOPICS, marker[1])) { out.push(line); continue; }

    let at = i + 1;
    while (at < lines.length && !lines[at].trim()) at++;
    const paragraph = [];
    while (at < lines.length && lines[at].trim()) paragraph.push(lines[at++]);
    if (!paragraph.length || /^(#|>|```|~~~|<!--)/.test(paragraph[0])) { out.push(line); continue; }

    out.push(stash(store, heroHtml(marker[1], paragraph.join('\n'))));
    i = at - 1;
  }
  return out.join('\n');
}
