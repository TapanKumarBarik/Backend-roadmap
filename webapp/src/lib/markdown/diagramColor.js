import { parseColor } from './diagramFit.js';
import { extractDiagramSteps } from './diagramStep.js';

// Colour for every drawn diagram (a ```mermaid fence in a lesson). The theme (lib/markdown/mermaidDraw.js themeVariables) gives every diagram type a blue-tinted
// base: nodes, states, classes and entities, slate lines, amber notes. On top of it this module colours what carries meaning:
//  - a flowchart node by its role: a decision (diamond) amber, a data store (cylinder) green, a start/end (rounded) violet, a connector (circle) pink, the rest blue;
//  - a sequence diagram participant in a colour of its own (the six step colours, in order), its lifeline in a paler one, and each message in the colour of
//    the participant that sends it, with the text in a mix of that colour and the ink so it still reads.
// A node the author coloured (style X fill:..., classDef) is left alone. It runs after the drawing is on the page, before the labels' contrast is checked.

const TEAL = parseColor('#0a6a8a');
const SLATE = parseColor('#475569');
const MINT = parseColor('#0f766e');
const AMBER = parseColor('#b45309');

const BLUE = 0; const VIOLET = 1; const PINK = 2; const AMBER_IDX = 3; const GREEN = 4;
const PALETTE = [TEAL, SLATE, TEAL, AMBER, MINT];

/** The colour `t` (0 to 1) of the way from `b` to `a`, all {r, g, b}: t of `a`, the rest `b`. */
export function mix(a, b, t) {
  const c = (k) => Math.round(a[k] * t + b[k] * (1 - t));
  return { r: c('r'), g: c('g'), b: c('b') };
}

/** A {r, g, b} as a CSS rgb() string, and as #rrggbb (Mermaid's theme variables take either; its derived colours are computed from hex most reliably). */
export const css = ({ r, g, b }) => `rgb(${r}, ${g}, ${b})`;
export const hex = ({ r, g, b }) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** The colour of a line or border in `c`'s hue: a little off the pure hue so it holds on the page (darker on a light page, lighter on a dark one). */
export const lift = (c, dark) => (dark ? mix(c, { r: 255, g: 255, b: 255 }, 0.62) : mix(c, { r: 0, g: 0, b: 0 }, 0.85));

/** The message lines and texts of a sequence diagram in the order they were written: each message is its text elements (one for each wrapped line), then its line. */
export function messageGroups(svg) {
  const groups = [];
  let texts = [];
  for (const el of svg.querySelectorAll('.messageText, .messageLine0, .messageLine1')) {
    if (el.classList.contains('messageText')) texts.push(el);
    else { groups.push({ texts, line: el }); texts = []; }
  }
  return groups;
}

function role(node) {
  const shape = node.firstElementChild;
  if (!shape) return BLUE;
  const tag = shape.tagName.toLowerCase();
  if (tag === 'polygon') return AMBER_IDX;
  if (tag === 'circle' || tag === 'ellipse') return PINK;
  if (tag === 'path') return GREEN;
  if (tag === 'g') return VIOLET;
  if (tag === 'rect' && Number(shape.getAttribute('rx')) > Number(shape.getAttribute('height')) / 3) return VIOLET;
  return BLUE;
}

const near = (a, b) => a && b && Math.abs(a.r - b.r) <= 3 && Math.abs(a.g - b.g) <= 3 && Math.abs(a.b - b.b) <= 3;

/**
 * Colour the drawing in `root` (an element that holds the svg). `source` is the diagram's text, for who sends each message. `look`: { dark, card, ink, plain }, the
 * theme's card colour and ink as {r, g, b}, and `plain` the fill a node has when nobody coloured it (the theme's primary colour).
 */
export function colorizeDiagram(root, source, look) {
  const svg = root.querySelector('svg');
  if (!svg) return;
  const kind = svg.getAttribute('aria-roledescription') || '';
  const tint = look.dark ? 0.26 : 0.12;
  const hue = (i) => PALETTE[i % PALETTE.length];

  if (kind.startsWith('flowchart')) {
    for (const node of svg.querySelectorAll('g.node')) {
      const shapes = node.firstElementChild && node.firstElementChild.tagName.toLowerCase() === 'g' ? [...node.firstElementChild.querySelectorAll('path')] : [node.firstElementChild];
      const first = shapes.find(Boolean);
      if (!first) continue;
      const fill = parseColor(getComputedStyle(first).fill);
      if (!near(fill, look.plain)) continue; // the author coloured it
      const c = hue(role(node));
      for (const shape of shapes) {
        if (!shape) continue;
        shape.style.fill = css(mix(c, look.card, tint));
        shape.style.stroke = css(lift(c, look.dark));
      }
    }
    return;
  }

  if (kind === 'sequence') {
    const actors = [];
    for (const el of svg.querySelectorAll('.actor-top[name]')) if (!actors.includes(el.getAttribute('name'))) actors.push(el.getAttribute('name'));
    const seqColors = [TEAL, SLATE];
    const colorOf = new Map(actors.map((name, i) => [name, seqColors[i % seqColors.length]]));
    for (const [name, c] of colorOf) {
      for (const el of svg.querySelectorAll(`[name="${CSS.escape(name)}"]`)) {
        if (el.matches('rect.actor')) { el.style.fill = css(mix(c, look.card, look.dark ? 0.24 : 0.11)); el.style.stroke = css(lift(c, look.dark)); el.style.strokeWidth = '1.5px'; }
        else if (el.matches('line.actor-line')) { el.style.stroke = css(mix(SLATE, look.card, 0.42)); }
        else if (el.matches('g.actor-man')) { for (const part of el.querySelectorAll('circle, line, path')) part.style.stroke = css(lift(c, look.dark)); }
      }
    }
    const parsed = extractDiagramSteps(source || '');
    const groups = messageGroups(svg);
    if (parsed && parsed.kind === 'sequence') {
      const n = Math.min(parsed.steps.length, groups.length);
      const msgStroke = css(lift(SLATE, look.dark));
      const msgInk = css(look.ink);
      for (let i = 0; i < n; i += 1) {
        groups[i].line.style.stroke = msgStroke;
        for (const t of groups[i].texts) t.style.fill = msgInk;
      }
    }
  }
}
