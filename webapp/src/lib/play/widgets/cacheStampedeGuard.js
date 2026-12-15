import { h } from '../dom.js';

const STRATEGIES = [
  {
    id: 'none',
    label: 'No Protection',
    dbHits: '1,000 concurrent DB queries for the same key!',
    p99: 'p99 spikes 500ms -> 8,000ms (connection pool exhausted)',
    note: 'When a hot key expires under 1,000 req/s, every worker misses Redis simultaneously and stampedes the database.'
  },
  {
    id: 'singleflight',
    label: 'Singleflight / Mutex',
    dbHits: '1 DB query (999 callers wait on the in-flight promise)',
    p99: 'p99 stays ~45ms (1 DB round-trip + shared fill)',
    note: 'Coalesces identical concurrent cache misses per process (singleflight) or across instances (distributed lock / lease).'
  },
  {
    id: 'jitter',
    label: 'Jittered TTL + Early Refresh',
    dbHits: '1 async background refresh before hard TTL expiry',
    p99: 'p99 stays ~1-2ms (zero user-facing miss)',
    note: 'Randomizing TTLs (+/- 15%) prevents synchronized mass expiry (cache avalanche), while probabilistic early refresh hides DB latency.'
  }
];

/** Interactive Cache Stampede / Thundering Herd defense comparator. */
export function mount(body) {
  let active = 'none';

  const btns = STRATEGIES.map((s) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { active = s.id; refresh(); } }, s.label)
  );

  const hitsEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const latEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const noteEl = h('p', { style: 'margin:0;opacity:0.9;font-size:0.92em', 'aria-live': 'polite' });

  function refresh() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(STRATEGIES[i].id === active)));
    const s = STRATEGIES.find((x) => x.id === active) || STRATEGIES[0];
    hitsEl.textContent = `Origin DB Load (1,000 req/s on expiry): ${s.dbHits}`;
    latEl.textContent = s.p99;
    noteEl.textContent = s.note;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Stampede defense strategy' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      hitsEl, latEl, noteEl
    )
  );
  refresh();
  return null;
}
