import { h } from '../dom.js';

const MODES = {
  vector: {
    label: 'Vector-Only RAG (Top-3 Chunks)',
    retrieved: 'Chunk 1: "Acme Corp supplies Sensor-X" | Chunk 2: "Sensor-X is used in BrakeModule"',
    missed: 'Missed: "Acme Corp HQ is in Sanctioned-Region-Z" (no shared embedding keywords with "BrakeModule"!).',
    answer: 'LLM Hallucination Risk: "No sanctioned suppliers found" (FALSE NEGATIVE).'
  },
  graphrag: {
    label: 'Hybrid GraphRAG (Vector + 2-Hop Cypher)',
    retrieved: 'Seed: (:Module {name:"BrakeModule"}) <-[:USED_IN]- (:Part {name:"Sensor-X"}) <-[:SUPPLIES]- (:Supplier {name:"Acme"}) -[:LOCATED_IN]-> (:Region {sanctioned:true})',
    missed: '0 missed hops: deterministic Cypher traversal pulls the exact 3-hop provenance subgraph.',
    answer: 'Grounded Answer: "Yes — Acme Corp (Sanctioned-Region-Z) supplies Sensor-X used in BrakeModule."'
  }
};

/** Interactive Vector RAG vs Hybrid GraphRAG multi-hop comparison. */
export function mount(body) {
  let mode = 'vector';

  const vBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = 'vector'; refresh(); } }, 'Vector-Only RAG');
  const gBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { mode = 'graphrag'; refresh(); } }, 'Hybrid GraphRAG');

  const qEl = h('p', { style: 'margin:0 0 6px;font-weight:700' });
  const retEl = h('p', { style: 'margin:0 0 4px;font-family:var(--font-mono,monospace);font-size:0.86em' });
  const missEl = h('p', { style: 'margin:0 0 4px;font-size:0.92em' });
  const ansEl = h('p', { style: 'margin:0;font-weight:700', 'aria-live': 'polite' });

  function refresh() {
    const m = MODES[mode];
    vBtn.setAttribute('aria-pressed', String(mode === 'vector'));
    gBtn.setAttribute('aria-pressed', String(mode === 'graphrag'));
    qEl.textContent = 'Query: "Which suppliers of BrakeModule parts are in a sanctioned region?"';
    retEl.textContent = `Context: ${m.retrieved}`;
    missEl.textContent = m.missed;
    ansEl.textContent = m.answer;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Retrieval mode' }, vBtn, gBtn)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      qEl, retEl, missEl, ansEl
    )
  );
  refresh();
  return null;
}
