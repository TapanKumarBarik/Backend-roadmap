// Renders a Cypher QueryResult ({ columns, rows, graph: { nodes, edges } }) into safe HTML
// for the lesson snippet output panel (.cb-out) and Practice results.

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCell(val) {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

const LABEL_COLORS = {
  Author: '#5a1fe0',
  Work: '#0f766e',
  Topic: '#b45309',
  Institution: '#1d4ed8',
  Source: '#9333ea'
};

export function renderCypherGraphSvg(graph) {
  const nodes = (graph && graph.nodes) || [];
  const edges = (graph && graph.edges) || [];
  if (!nodes.length) return '';

  const shownNodes = nodes.slice(0, 18);
  const shownIds = new Set(shownNodes.map((n) => n.id));
  const shownEdges = edges.filter((e) => shownIds.has(e.start) && shownIds.has(e.end));

  const w = 540;
  const h = 270;
  const cx = w / 2;
  const cy = h / 2;
  const rx = 195;
  const ry = 96;
  const pos = new Map();

  shownNodes.forEach((n, i) => {
    const angle = (2 * Math.PI * i) / shownNodes.length - Math.PI / 2;
    pos.set(n.id, {
      x: Math.round(cx + (shownNodes.length === 1 ? 0 : rx * Math.cos(angle))),
      y: Math.round(cy + (shownNodes.length === 1 ? 0 : ry * Math.sin(angle)))
    });
  });

  const edgeSvg = shownEdges.map((e) => {
    const a = pos.get(e.start);
    const b = pos.get(e.end);
    if (!a || !b) return '';
    const mx = Math.round((a.x + b.x) / 2);
    const my = Math.round((a.y + b.y) / 2);
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--border-strong, #8a8a82)" stroke-width="1.3" marker-end="url(#cy-arrow)" />`
      + `<text x="${mx}" y="${my - 3}" text-anchor="middle" font-size="11" fill="var(--fg-subtle, #676d77)">${esc(e.type)}</text>`;
  }).join('');

  const nodeSvg = shownNodes.map((n) => {
    const p = pos.get(n.id);
    const lbl = (n.labels && n.labels[0]) || 'Node';
    const fill = LABEL_COLORS[lbl] || '#5a1fe0';
    const rawName = (n.properties && (n.properties.name || n.properties.title || n.properties.openalex_id)) || n.id;
    const shortName = String(rawName).length > 18 ? `${String(rawName).slice(0, 16)}…` : String(rawName);
    return `<g><circle cx="${p.x}" cy="${p.y}" r="16" fill="${fill}" fill-opacity="0.16" stroke="${fill}" stroke-width="1.6" />`
      + `<text x="${p.x}" y="${p.y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--fg, #16181c)">${esc(lbl.slice(0, 1))}<title>${esc(lbl)}</title></text>`
      + `<text x="${p.x}" y="${p.y + 30}" text-anchor="middle" font-size="12" fill="var(--fg, #16181c)">${esc(shortName)}</text></g>`;
  }).join('');

  return `<svg viewBox="0 0 ${w} ${h}" class="cy-graph-svg" role="img" aria-label="Matched graph with ${shownNodes.length} nodes and ${shownEdges.length} relationships" style="width:100%;max-width:${w}px;height:auto;display:block;margin-top:10px;border:1px solid var(--border-subtle);border-radius:6px;background:var(--bg-raised)">`
    + '<defs><marker id="cy-arrow" viewBox="0 0 10 10" refX="24" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--border-strong, #8a8a82)" /></marker></defs>'
    + edgeSvg + nodeSvg + '</svg>';
}

export function renderCypherOutputHtml(res) {
  const cols = res.columns || [];
  const rows = res.rows || [];
  const head = `<thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>`;
  const body = rows.length
    ? `<tbody>${rows.map((r) => `<tr>${r.map((cell) => `<td>${esc(formatCell(cell))}</td>`).join('')}</tr>`).join('')}</tbody>`
    : `<tbody><tr><td colspan="${Math.max(1, cols.length)}">0 rows returned</td></tr></tbody>`;
  const table = `<div style="overflow-x:auto"><table class="pr-table">${head}${body}</table></div>`;
  const graphSvg = renderCypherGraphSvg(res.graph);
  return table + graphSvg;
}
