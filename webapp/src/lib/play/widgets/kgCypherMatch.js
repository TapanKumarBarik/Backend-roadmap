import { h } from '../dom.js';

const STEPS = [
  {
    clause: '1. MATCH (a:Author)',
    state: 'Candidate nodes: [Ada (1998),Grace (2022), Alan (2024)]',
    detail: 'Label scan finds all nodes labeled :Author (3 nodes).'
  },
  {
    clause: '2. -[:AUTHORED]->(w:Work)',
    state: 'Paths: (Ada)->(Paper1998), (Grace)->(Paper2022), (Alan)->(Paper2024)',
    detail: 'Traverses outgoing :AUTHORED relationships from each candidate author to :Work nodes.'
  },
  {
    clause: '3. WHERE w.year >= 2020',
    state: 'Filtered paths: (Grace)->(Paper2022), (Alan)->(Paper2024)',
    detail: 'Drops (Ada)->(Paper1998) because w.year (1998) < 2020.'
  },
  {
    clause: '4. RETURN a.name, w.title',
    state: 'Rows: [{Grace, "Graph RAG"}, {Alan, "KG Embeddings"}]',
    detail: 'Projects only the requested properties into the final tabular result.'
  }
];

/** Interactive Cypher MATCH -> WHERE -> RETURN execution stepper. */
export function mount(body) {
  let idx = 0;

  const btns = STEPS.map((s, i) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { idx = i; refresh(); } }, `Step ${i + 1}`)
  );

  const clauseEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace)' });
  const stateEl = h('p', { style: 'margin:0 0 4px;font-family:var(--font-mono,monospace);font-size:0.9em' });
  const detailEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    const s = STEPS[idx];
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)));
    clauseEl.textContent = s.clause;
    stateEl.textContent = s.state;
    detailEl.textContent = s.detail;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Cypher clause' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      clauseEl, stateEl, detailEl
    )
  );
  refresh();
  return null;
}
