import { h } from '../dom.js';

const POLICIES = [
  { id: 'lru', label: 'LRU (Recency)' },
  { id: 'lfu', label: 'LFU (Frequency)' },
  { id: 'fifo', label: 'FIFO (Insertion Order)' }
];

// Sequence on capacity=3: A, A, A, B, C, D (evicts!), A (hit/miss?)
const TRACE = {
  lru: {
    beforeD: 'Slots before D: [B (recent), C (newest), A (oldest)] — A had 3 hits earlier but was not touched most recently.',
    onD: 'D arrives -> LRU evicts A (oldest access), keeping [B, C, D].',
    onNextA: 'Next request for hot key A: CACHE MISS (had to re-fetch from DB)!'
  },
  lfu: {
    beforeD: 'Slots before D: [A (freq=3), B (freq=1), C (freq=1)] — A has highest frequency.',
    onD: 'D arrives -> LFU evicts B (lowest freq=1), keeping [A, C, D].',
    onNextA: 'Next request for hot key A: CACHE HIT (0 DB load)!'
  },
  fifo: {
    beforeD: 'Queue before D: [A (first in), B, C (last in)] — ignores access frequency and recency.',
    onD: 'D arrives -> FIFO evicts A (inserted first), keeping [B, C, D].',
    onNextA: 'Next request for hot key A: CACHE MISS (even though A was hit 3 times)!'
  }
};

/** Interactive LRU vs. LFU vs. FIFO cache eviction comparison on a 3-slot cache. */
export function mount(body) {
  let policy = 'lru';

  const btns = POLICIES.map((p) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { policy = p.id; refresh(); } }, p.label)
  );

  const traceEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const evictEl = h('p', { style: 'margin:0 0 6px;font-weight:700;font-size:0.92em' });
  const hitEl = h('p', { style: 'margin:0;opacity:0.9;font-size:0.92em', 'aria-live': 'polite' });

  function refresh() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(POLICIES[i].id === policy)));
    const t = TRACE[policy] || TRACE.lru;
    traceEl.textContent = `Accesses [A, A, A, B, C] on cap=3 -> ${t.beforeD}`;
    evictEl.textContent = t.onD;
    hitEl.textContent = t.onNextA;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Eviction policy' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      traceEl, evictEl, hitEl
    )
  );
  refresh();
  return null;
}
