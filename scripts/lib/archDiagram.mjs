// An architecture diagram, drawn as SVG from a small description, for the pages that are built from data (the project builder, the concept map). The description names the boxes, puts them
// in columns that read from left to right (clients, then the services that answer them, then where the data lives) and says which box talks to which:
//
//   { columns: [['browser'], ['api', 'worker']], nodes: { browser: { label: 'Browser', kind: 'client' }, api: { label: 'API servers', sub: 'rate limit', kind: 'service' }, ... },
//     edges: [['browser', 'api', 'POST /links'], ['api', 'cache'], ['api', 'db', '', { both: true }]] }
//
// Nothing here is an image to download: it follows the theme (every colour is a variable of the page's stylesheet), scales to its container, and has a text description for a screen
// reader, so the diagram says nothing a reader of the words does not also get. `kind` is 'client', 'service', 'store' (a database, a cache), 'queue' or 'external'.
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/%/g, '&#37;');
const num = (n) => Math.round(n * 10) / 10;

const NODE_W = 140;
const NODE_H = 46;
const COL_GAP = 110;
const ROW_GAP = 28;
const MARGIN = 10;

export const KINDS = ['client', 'service', 'store', 'queue', 'external'];

/**
 * @param {{ columns: string[][], nodes: Record<string, { label: string, sub?: string, kind: string }>, edges: any[][] }} spec   an edge is [from, to, label?, { both? }?]
 * @param {{ id: string, title: string, description: string }} meta  `id` makes the arrowhead's name unique on a page that has several diagrams
 */
export function renderDiagram(spec, { id, title, description }) {
  const tallest = Math.max(...spec.columns.map((c) => c.length));
  const height = tallest * NODE_H + (tallest - 1) * ROW_GAP + 2 * MARGIN;
  const width = spec.columns.length * NODE_W + (spec.columns.length - 1) * COL_GAP + 2 * MARGIN;
  /** @type {Record<string, { x: number, y: number }>} */
  const at = {};
  spec.columns.forEach((column, c) => {
    const used = column.length * NODE_H + (column.length - 1) * ROW_GAP;
    column.forEach((nodeId, r) => {
      if (!spec.nodes[nodeId]) throw new Error(`the diagram "${id}" has no box called "${nodeId}"`);
      at[nodeId] = { x: MARGIN + c * (NODE_W + COL_GAP), y: MARGIN + (height - 2 * MARGIN - used) / 2 + r * (NODE_H + ROW_GAP) };
    });
  });
  const marker = `${id}-arrow`;
  const edges = spec.edges.map(([from, to, label, opts]) => {
    const a = at[from];
    const b = at[to];
    if (!a || !b) throw new Error(`the diagram "${id}" has an arrow between "${from}" and "${to}" and one of them is not in a column`);
    const forward = b.x > a.x;
    const sameColumn = b.x === a.x;
    let d;
    let lx;
    let ly;
    if (sameColumn) {
      const down = b.y > a.y;
      const x = a.x + NODE_W / 2;
      const y1 = down ? a.y + NODE_H : a.y;
      const y2 = down ? b.y : b.y + NODE_H;
      d = `M${num(x)} ${num(y1)}L${num(x)} ${num(y2)}`;
      lx = x + 6;
      ly = (y1 + y2) / 2;
    } else {
      const x1 = forward ? a.x + NODE_W : a.x;
      const x2 = forward ? b.x : b.x + NODE_W;
      const y1 = a.y + NODE_H / 2;
      const y2 = b.y + NODE_H / 2;
      const mid = (x1 + x2) / 2;
      d = `M${num(x1)} ${num(y1)}C${num(mid)} ${num(y1)} ${num(mid)} ${num(y2)} ${num(x2)} ${num(y2)}`;
      // an arrow that skips a column passes behind that column's boxes, so its label goes in the first gap, over the part of the line that is still level; otherwise the middle
      const skips = Math.abs(x2 - x1) > COL_GAP + 1;
      lx = skips ? x1 + (forward ? 1 : -1) * COL_GAP / 2 : mid;
      ly = skips ? y1 : (y1 + y2) / 2;
    }
    const text = label ? `<text class="ad-edge-label" x="${num(lx)}" y="${num(ly - 5)}" text-anchor="${sameColumn ? 'start' : 'middle'}">${esc(label)}</text>` : '';
    const both = opts && opts.both;
    return `<path class="ad-edge" d="${d}" marker-end="url(#${marker})"${both ? ` marker-start="url(#${marker}-back)"` : ''}/>${text}`;
  }).join('');
  const boxes = Object.entries(at).map(([nodeId, p]) => {
    const node = spec.nodes[nodeId];
    const lines = node.sub
      ? `<text class="ad-label" x="${num(p.x + NODE_W / 2)}" y="${num(p.y + 20)}" text-anchor="middle">${esc(node.label)}</text><text class="ad-sub" x="${num(p.x + NODE_W / 2)}" y="${num(p.y + 36)}" text-anchor="middle">${esc(node.sub)}</text>`
      : `<text class="ad-label" x="${num(p.x + NODE_W / 2)}" y="${num(p.y + NODE_H / 2 + 4.5)}" text-anchor="middle">${esc(node.label)}</text>`;
    return `<g class="ad-node" data-kind="${esc(node.kind)}"><rect x="${num(p.x)}" y="${num(p.y)}" width="${NODE_W}" height="${NODE_H}" rx="${node.kind === 'store' ? 14 : 7}"/>${lines}</g>`;
  }).join('');
  const defs = `<defs><marker id="${marker}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1L9 5L1 9z" class="ad-head"/></marker><marker id="${marker}-back" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M9 1L1 5L9 9z" class="ad-head"/></marker></defs>`;
  return `<svg class="ad" viewBox="0 0 ${num(width)} ${num(height)}" role="img" aria-labelledby="${id}-t ${id}-d"><title id="${id}-t">${esc(title)}</title><desc id="${id}-d">${esc(description)}</desc>${defs}${edges}${boxes}</svg>`;
}

/** The same diagram in words: "Browser sends POST /links to API servers." for each arrow, so the text carries everything the picture does. */
/** @param {{ nodes: Record<string, { label: string }>, edges: any[][] }} spec */
export function describeDiagram(spec) {
  return spec.edges.map(([from, to, label, opts]) => {
    const a = spec.nodes[from].label;
    const b = spec.nodes[to].label;
    return opts && opts.both ? `${a} and ${b} talk both ways${label ? ` (${label})` : ''}.` : `${a} talks to ${b}${label ? ` (${label})` : ''}.`;
  });
}
