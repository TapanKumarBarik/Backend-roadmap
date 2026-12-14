import { h } from '../dom.js';

const HOPS = [1, 2, 3, 4];
const FANOUT = 8;
const TOTAL_ROWS = 100000;

/** Interactive Relational JOIN vs Graph Adjacency cost comparator across 1-4 hops. */
export function mount(body) {
  let hops = 2;

  const btns = HOPS.map((k) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { hops = k; refresh(); } }, `${k}-Hop Query`)
  );

  const sqlEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const graphEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const noteEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(HOPS[i] === hops)));
    const visited = Math.round((FANOUT ** hops - 1) / (FANOUT - 1));
    const sqlOps = hops * Math.round(Math.log2(TOTAL_ROWS)) * visited;
    const graphOps = visited;

    sqlEl.textContent = `Relational (WITH RECURSIVE + B-Tree JOINs): ~${sqlOps.toLocaleString()} index probes across ${hops} self-joins`;
    graphEl.textContent = `Graph (Index-Free Adjacency): ${graphOps.toLocaleString()} direct pointer hops`;
    noteEl.textContent = hops >= 3
      ? `At ${hops} hops, SQL pays ~${Math.round(sqlOps / graphOps)}x more index-lookup overhead per edge traversed.`
      : 'At 1–2 hops both are fast; graph advantage compounds rapidly at 3+ hops.';
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Traversal depth' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      sqlEl, graphEl, noteEl
    )
  );
  refresh();
  return null;
}
