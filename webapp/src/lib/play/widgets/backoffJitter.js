import { h } from '../dom.js';

const STRATEGIES = {
  fixed: {
    label: 'Fixed Delay (1000 ms)',
    delays: [1000, 1000, 1000, 1000],
    peak: '100% of clients hit the server at the exact same millisecond (thundering herd!).'
  },
  exp: {
    label: 'Exponential (No Jitter)',
    delays: [500, 1000, 2000, 4000],
    peak: 'Delays grow, but synchronized clients STILL collide in sharp spikes at 500ms, 1000ms, 2000ms.'
  },
  jitter: {
    label: 'Exponential + Full Jitter',
    delays: ['0–500', '0–1000', '0–2000', '0–4000'],
    peak: 'Retries spread uniformly across each window—peak retry QPS drops by ~5x!'
  }
};

/** Interactive Retry Backoff & Full Jitter comparison across 4 attempts. */
export function mount(body) {
  let key = 'fixed';

  const btns = Object.entries(STRATEGIES).map(([k, v]) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { key = k; refresh(); } }, v.label)
  );

  const headEl = h('p', { style: 'font-weight:700;margin:0 0 6px' });
  const schedEl = h('p', { style: 'margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const noteEl = h('p', { style: 'margin:0', 'aria-live': 'polite' });

  function refresh() {
    const s = STRATEGIES[key];
    Object.keys(STRATEGIES).forEach((k, i) => btns[i].setAttribute('aria-pressed', String(k === key)));
    headEl.textContent = s.label;
    schedEl.textContent = s.delays.map((d, i) => `Retry #${i + 1}: ${d} ms`).join('  ->  ');
    noteEl.textContent = s.peak;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Retry strategy' }, ...btns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      headEl, schedEl, noteEl
    )
  );
  refresh();
  return null;
}
