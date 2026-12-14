import { parseMarkdown } from './math.js';
import { stash } from './htmlStash.js';

// Structured content blocks.
//
// Technical prose here is well typeset but structurally flat: a definition,
// a worked example and a warning all render as identical paragraphs, so a
// reader has nothing to navigate by and skimming a 2,700-word module tells
// you nothing about what's in it.
//
// The syntax is GitHub's alert syntax, extended. That choice is deliberate:
// these files are read on GitHub as well as in this app, and GitHub renders
// `> [!NOTE]` natively and degrades every unknown type to a plain
// blockquote. So a module using these still reads correctly in the repo,
// and a module using none of them renders exactly as it always has.
//
//   > [!key] Never make a user wait for work that doesn't have to happen
//   > inside their request.
//
//   > [!check]
//   > - Explain why a queue is not a thread pool
//   > - Describe what happens when a worker dies mid-job

// The seven that carry the curriculum's own teaching structure. These are
// what the editor offers, and the order is the order they tend to appear
// in a module: state the idea, show it, model it, warn about it, then
// practise and check.
const AUTHORED = [
  ['key', 'Key idea', 'key'],
  ['example', 'Example', 'example'],
  ['model', 'Mental model', 'model'],
  ['pitfall', 'Pitfall', 'pitfall'],
  ['interview', 'Interview', 'interview'],
  ['exercise', 'Exercise', 'exercise'],
  ['check', 'Check your understanding', 'check']
];

const BLOCKS = Object.fromEntries(AUTHORED.map(([k, label, cls]) => [k, { label, cls }]));

// GitHub's five native alert types render too, so content written for the
// repo's own reader keeps its meaning here instead of printing a literal
// "[!NOTE]" into the page. Not offered in the editor — they overlap with
// the seven above, and two ways to say "pitfall" is one too many.
Object.assign(BLOCKS, {
  note: { label: 'Note', cls: 'note' },
  tip: { label: 'Tip', cls: 'tip' },
  important: { label: 'Important', cls: 'key' },
  warning: { label: 'Warning', cls: 'pitfall' },
  caution: { label: 'Caution', cls: 'pitfall' }
});

// A lecture's five ideas on one card, a numbered list under "In 60 seconds" (styles/lecture-hue.css numbers them in the lecture's colour). Written by the
// lecture's author for the site's lectures only, so it is not offered in the editor, and GitHub shows it as the quoted list it is.
BLOCKS.sixty = { label: 'In 60 seconds', cls: 'sixty' };
BLOCKS.cheatsheet = { label: 'Master Cheat Sheet', cls: 'cheatsheet' };

const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Renders a `> [!cheatsheet] Title` block into a paper-like grid of colour-accented cards split by `###` headings. */
function renderCheatSheet(lines, title) {
  const sections = [];
  let current = null;
  for (const line of lines) {
    const h3 = /^###[ \t]+(.+)$/.exec(line);
    if (h3) {
      if (current) sections.push(current);
      current = { heading: h3[1].trim(), body: [] };
    } else {
      if (!current) current = { heading: '', body: [] };
      current.body.push(line);
    }
  }
  if (current) sections.push(current);

  const cards = sections
    .filter((s) => s.heading || s.body.some((l) => l.trim()))
    .map((s, idx) => {
      const html = parseMarkdown(s.body.join('\n').trim());
      const head = s.heading ? `<h3 class="cs-card__h">${parseMarkdown(s.heading).replace(/^<p>|<\/p>\n?$/g, '')}</h3>` : '';
      return `<section class="cs-card cs-card--${idx % 4}">${head}<div class="cs-card__b">${html}</div></section>`;
    })
    .join('');

  const label = escHtml(title || BLOCKS.cheatsheet.label);
  return `<div class="cblock cblock-cheatsheet"><div class="cblock-h">${label}</div><div class="cblock-b cs-grid">${cards}</div></div>`;
}

export const BLOCK_TYPES = AUTHORED.map(([key, label]) => ({ key, label }));
/** Every block's heading and style class, by its marker ("pitfall" -> { label: 'Pitfall', cls: 'pitfall' }): the PDFs of the SDE Program print the same names. */
export const BLOCK_SPECS = BLOCKS;

const OPENER = /^>[ \t]*\[!([A-Za-z]+)\][ \t]*(.*)$/;
// Deliberately column-zero only, and the closing marker must match the
// opening one. An earlier version allowed leading whitespace, which
// counted an indented closing fence whose opener sat inside a list item
// ("1. ```") — an odd number of matches left every line after it treated
// as code, silently dropping the blocks further down the file.
//
// Column-zero is not a shortcut here, it's the correct scope: OPENER also
// requires ">" at column zero, so an indented fence can never contain a
// line this function would transform.
const FENCE = /^(`{3,}|~{3,})/;

// Runs before marked sees the document (same stage as renderTabs) so it
// reads clean markdown rather than trying to unpick marked's blockquote
// output. The rendered block is stashed rather than spliced in — a block
// containing a code sample with a blank line would otherwise be cut in
// half by marked, exactly as tab panes were. See htmlStash.js.
export function renderBlocks(md, store) {
  const lines = md.split('\n');
  const out = [];
  let fenceChar = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Never transform inside a fenced code block — a module explaining
    // this very syntax would otherwise have its example eaten.
    const fence = line.match(FENCE);
    if (fence) {
      const marker = fence[1][0];
      if (!fenceChar) fenceChar = marker;
      else if (fenceChar === marker) fenceChar = null;
    }
    if (fenceChar) { out.push(line); continue; }

    const m = line.match(OPENER);
    const spec = m && BLOCKS[m[1].toLowerCase()];
    if (!spec) { out.push(line); continue; }

    // Collect the rest of the blockquote, stripping one level of "> ".
    const body = [];
    const headerArg = m[2].trim();
    if (headerArg && spec.cls !== 'cheatsheet') body.push(m[2]);
    let j = i + 1;
    for (; j < lines.length && /^>/.test(lines[j]); j++) {
      body.push(lines[j].replace(/^>[ \t]?/, ''));
    }
    i = j - 1;

    if (spec.cls === 'cheatsheet') {
      out.push(stash(store, renderCheatSheet(body, headerArg)));
      continue;
    }

    const inner = parseMarkdown(body.join('\n').trim());
    out.push(stash(
      store,
      `<div class="cblock cblock-${spec.cls}">`
      + `<div class="cblock-h">${spec.label}</div>`
      + `<div class="cblock-b">${inner}</div>`
      + '</div>'
    ));
  }

  return out.join('\n');
}
