import { h } from '../dom.js';

const LAMBDA_PRESETS = [100, 500, 1500, 3000];
const LATENCY_PRESETS = [10, 50, 200, 500];
const WORKER_POOL = 200;

/** Interactive Little's Law (L = lambda * W) concurrency & saturation playground. */
export function mount(body) {
  let lambda = 500;
  let latencyMs = 50;

  const lamBtns = LAMBDA_PRESETS.map((v) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { lambda = v; refresh(); } }, `${v} req/s`)
  );
  const latBtns = LATENCY_PRESETS.map((v) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { latencyMs = v; refresh(); } }, `${v} ms`)
  );

  const formulaEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace)' });
  const poolEl = h('p', { style: 'margin:0 0 4px', 'aria-live': 'polite' });
  const noteEl = h('p', { style: 'margin:0;opacity:0.85;font-size:0.92em' });

  function refresh() {
    lamBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(LAMBDA_PRESETS[i] === lambda)));
    latBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(LATENCY_PRESETS[i] === latencyMs)));

    const wSec = latencyMs / 1000;
    const L = Math.round(lambda * wSec * 10) / 10;
    const util = Math.round((L / WORKER_POOL) * 100);

    formulaEl.textContent = `L = λ × W = ${lambda} req/s × ${wSec.toFixed(3)} s = ${L} concurrent requests`;
    if (L > WORKER_POOL) {
      poolEl.textContent = `SATURATED: ${L} in-flight > ${WORKER_POOL} workers (${util}% load) — requests queue and time out!`;
      noteEl.textContent = 'Notice: even if arrival rate stays constant, a 4x latency spike multiplies required concurrency by 4x.';
    } else {
      poolEl.textContent = `HEALTHY: ${L} / ${WORKER_POOL} workers busy (${util}% pool utilization)`;
      noteEl.textContent = 'Little\'s Law holds regardless of arrival distribution: faster responses free workers immediately.';
    }
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Arrival rate lambda' }, ...lamBtns),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Response latency W' }, ...latBtns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      formulaEl, poolEl, noteEl
    )
  );
  refresh();
  return null;
}
