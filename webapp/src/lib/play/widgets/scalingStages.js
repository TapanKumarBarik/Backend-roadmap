import { h } from '../dom.js';

const STAGES = [
  {
    id: 0,
    name: 'Stage 0: Single Process (RAM)',
    latency: '0.1 ms (in-memory)',
    dbOffload: 0,
    maxSafeQps: 5000,
    buys: 'Zero network hops and zero ops overhead for local prototypes.',
    costs: 'All data vanishes on restart; cannot run >1 replica.'
  },
  {
    id: 1,
    name: 'Stage 1: External DB',
    latency: '2 ms (1 DB hop)',
    dbOffload: 0,
    maxSafeQps: 5000,
    buys: 'Durable state across restarts; multiple servers can share truth.',
    costs: 'Network hop + connection pool limits; single app VM is still a SPOF.'
  },
  {
    id: 2,
    name: 'Stage 2: LB + Stateless Fleet',
    latency: '3 ms (LB + app + DB)',
    dbOffload: 0,
    maxSafeQps: 5000,
    buys: 'Horizontal app scaling and zero-downtime rolling deploys.',
    costs: 'Strict stateless rule (no local RAM sessions); DB still takes 100% of reads.'
  },
  {
    id: 3,
    name: 'Stage 3: Shared Redis Cache',
    latency: '1 ms (cache hit)',
    dbOffload: 0.9,
    maxSafeQps: 50000,
    buys: 'Offloads ~90% of repetitive reads from PostgreSQL; shared invalidation.',
    costs: 'Stale reads within TTL window; cache stampede risk on cold keys.'
  },
  {
    id: 4,
    name: 'Stage 4: Global Edge CDN',
    latency: '15 ms (edge POP, 0 origin hops)',
    dbOffload: 0.98,
    maxSafeQps: 250000,
    buys: 'Absorbs 98% of read spikes at edge POPs close to users.',
    costs: 'Cannot recall cached 302 redirects instantly without an async Purge API call.'
  }
];

const QPS_PRESETS = [500, 5000, 25000, 100000];

/** Interactive playground for Stages 0-4 of system evolution against read QPS. */
export function mount(body) {
  let stageIdx = 0;
  let qps = 5000;

  const stageBtns = STAGES.map((s, i) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { stageIdx = i; refresh(); } }, `Stage ${s.id}`)
  );
  const qpsBtns = QPS_PRESETS.map((val) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { qps = val; refresh(); } }, `${val.toLocaleString()} QPS`)
  );

  const heading = h('p', { style: 'font-weight:700;margin:0 0 6px' });
  const metrics = h('p', { style: 'margin:0 0 8px;font-family:var(--font-mono,monospace);font-size:0.9em' });
  const buysEl = h('p', { style: 'margin:0 0 4px' });
  const costsEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    const s = STAGES[stageIdx];
    stageBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === stageIdx)));
    qpsBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(QPS_PRESETS[i] === qps)));

    const dbQps = Math.round(qps * (1 - s.dbOffload));
    const status = s.id === 0 && qps > 500
      ? 'WARNING: single-process RAM only (no durability, no failover)'
      : dbQps > 5000
        ? `BOTTLENECK: DB sees ${dbQps.toLocaleString()} QPS (> 5,000 safe limit)`
        : `HEALTHY: DB sees ${dbQps.toLocaleString()} QPS`;

    heading.textContent = s.name;
    metrics.textContent = `Traffic: ${qps.toLocaleString()} req/s | Read p99: ${s.latency} | ${status}`;
    buysEl.textContent = `What it buys: ${s.buys}`;
    costsEl.textContent = `What it costs: ${s.costs}`;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Architecture stage' }, ...stageBtns),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Read traffic QPS' }, ...qpsBtns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      heading, metrics, buysEl, costsEl
    )
  );
  refresh();
  return null;
}
