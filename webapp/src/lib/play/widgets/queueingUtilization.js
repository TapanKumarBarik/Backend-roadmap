import { h } from '../dom.js';

const UTILS = [0.5, 0.7, 0.85, 0.95, 0.99];
const SERVICE_MS = 10;

/** Interactive M/M/1 Queueing Theory utilization vs. wait-time explosion explorer. */
export function mount(body) {
  let rho = 0.7;

  const btns = UTILS.map((u) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { rho = u; refresh(); } }, `${Math.round(u * 100)}% util`)
  );

  const mathEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const noteEl = h('p', { style: 'margin:0;opacity:0.9;font-size:0.92em', 'aria-live': 'polite' });

  function refresh() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(UTILS[i] === rho)));
    const mult = rho / (1 - rho);
    const waitMs = Math.round(SERVICE_MS * mult * 10) / 10;
    const totalMs = Math.round((SERVICE_MS + waitMs) * 10) / 10;
    const avgQ = Math.round(((rho * rho) / (1 - rho)) * 10) / 10;

    mathEl.textContent = `ρ=${Math.round(rho * 100)}% | Service=${SERVICE_MS}ms | Queue Wait=${waitMs}ms | Total=${totalMs}ms | Avg Queue=${avgQ} reqs`;
    noteEl.textContent = rho >= 0.9
      ? 'Danger zone: going from 85% to 95% utilization multiplies queue wait by more than 3x! Keep steady-state fleets <= 60–70%.'
      : 'Below 75% utilization, queueing delay stays small relative to service time; leave headroom for bursts and node failures.';
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Server utilization rho' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      mathEl, noteEl
    )
  );
  refresh();
  return null;
}
