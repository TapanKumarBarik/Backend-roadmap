import { h } from '../dom.js';

const NINES = [
  { label: '99% (2 nines)', p: 0.99 },
  { label: '99.9% (3 nines)', p: 0.999 },
  { label: '99.95% (3.5 nines)', p: 0.9995 },
  { label: '99.99% (4 nines)', p: 0.9999 },
  { label: '99.999% (5 nines)', p: 0.99999 }
];

const TOPOLOGIES = [
  { key: 'single', label: '1 service' },
  { key: 'serial3', label: '3 serial deps' },
  { key: 'parallel2', label: '2 active-active replicas' }
];

function fmtDuration(mins) {
  if (mins >= 60) return `${(mins / 60).toFixed(1)} hrs/yr`;
  if (mins >= 1) return `${mins.toFixed(1)} min/yr`;
  return `${(mins * 60).toFixed(1)} sec/yr`;
}

/** Interactive Availability Nines & Serial vs Parallel SLA calculator. */
export function mount(body) {
  let nineIdx = 1;
  let topoIdx = 0;

  const nineBtns = NINES.map((n, i) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { nineIdx = i; refresh(); } }, n.label)
  );
  const topoBtns = TOPOLOGIES.map((t, i) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { topoIdx = i; refresh(); } }, t.label)
  );

  const slaEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace)' });
  const budgetEl = h('p', { style: 'margin:0 0 4px', 'aria-live': 'polite' });
  const explainEl = h('p', { style: 'margin:0;opacity:0.85;font-size:0.92em' });

  function refresh() {
    nineBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === nineIdx)));
    topoBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === topoIdx)));

    const p = NINES[nineIdx].p;
    const topo = TOPOLOGIES[topoIdx].key;
    let effective = p;
    let formula = `SLA = ${(p * 100).toFixed(3).replace(/\.?0+$/, '')}%`;
    let explain = 'Single dependency error budget over a 365-day year (525,600 minutes).';

    if (topo === 'serial3') {
      effective = p ** 3;
      formula = `Serial SLA = p³ = ${(effective * 100).toFixed(4)}%`;
      explain = 'Serial dependencies multiply failure: 3 services at 99.9% drop composite availability to ~99.7% (26.3 hrs/yr down).';
    } else if (topo === 'parallel2') {
      effective = 1 - (1 - p) ** 2;
      formula = `Parallel SLA = 1 - (1 - p)² = ${(effective * 100).toFixed(6)}%`;
      explain = 'Active-active redundancy requires BOTH replicas to fail simultaneously, squaring the failure probability.';
    }

    const downMins = (1 - effective) * 525600;
    slaEl.textContent = formula;
    budgetEl.textContent = `Allowed annual downtime: ${fmtDuration(downMins)} (${(downMins / 12).toFixed(2)} min/month)`;
    explainEl.textContent = explain;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Per-component SLA' }, ...nineBtns),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Topology' }, ...topoBtns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      slaEl, budgetEl, explainEl
    )
  );
  refresh();
  return null;
}
