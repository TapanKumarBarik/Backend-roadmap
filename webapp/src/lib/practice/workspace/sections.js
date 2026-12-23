// A problem's statement cut into the parts a reader folds away: what the markdown calls a heading ("## Examples"), or, since statements are mostly written with a
// line of bold on its own ("**Examples**"), that line. Pure: markdown in, parts out; nothing is rewritten, so each part renders exactly as it did inside the whole.

const ATX = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const BOLD_LINE = /^(?:\*\*|__)([^*_][^*]*?)(?:\*\*|__)\s*:?\s*$/;
const FENCE = /^\s*(```|~~~)/;

/** A heading's words without the markdown around them (`code` ticks, emphasis, a link's brackets). */
export function plainTitle(text) {
  return String(text)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.:]\s*$/, '')
    .trim();
}

const slugOf = (title, taken) => {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part';
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  taken.add(id);
  return id;
};

/**
 * `{ intro, sections }`: the markdown before the first heading, and each part as `{ id, title, body }` (the heading's own line is not in `body`). A statement with
 * fewer than `min` headings is not cut up: `sections` is empty and `intro` is all of it. Headings inside a fenced block are not headings. When there are `#` headings the
 * bold lines stay inside their parts; only without them do the bold lines cut it.
 * @param {string} markdown
 * @param {{ min?: number }} [options]
 */
export function splitStatement(markdown, { min = 1 } = {}) {
  const text = String(markdown || '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const marks = []; // { at, kind, level, title }
  let inFence = false;
  lines.forEach((line, i) => {
    if (FENCE.test(line)) { inFence = !inFence; return; }
    if (inFence) return;
    const atx = ATX.exec(line);
    if (atx) { marks.push({ at: i, kind: 'atx', level: atx[1].length, title: plainTitle(atx[2]) }); return; }
    const bold = BOLD_LINE.exec(line.trim());
    if (bold && (i === 0 || lines[i - 1].trim() === '') && i + 1 < lines.length) marks.push({ at: i, kind: 'bold', level: 99, title: plainTitle(bold[1]) });
  });
  const atxMarks = marks.filter((m) => m.kind === 'atx');
  const top = atxMarks.length ? Math.min(...atxMarks.map((m) => m.level)) : null;
  const cuts = (top === null ? marks : atxMarks.filter((m) => m.level === top)).filter((m) => m.title);
  if (cuts.length < min) return { intro: text, sections: [] };
  const taken = new Set();
  const sections = cuts.map((m, k) => {
    const end = k + 1 < cuts.length ? cuts[k + 1].at : lines.length;
    return { id: slugOf(m.title, taken), title: m.title, body: lines.slice(m.at + 1, end).join('\n').replace(/^\n+|\n+$/g, '') };
  });
  return { intro: lines.slice(0, cuts[0].at).join('\n').replace(/\n+$/, ''), sections };
}

/** True when a statement is long enough for a table of contents: at least `parts` parts and `chars` characters. */
export const wantsContents = (markdown, sections, { parts = 3, chars = 1400 } = {}) => sections.length >= parts && String(markdown || '').length >= chars;
