import { h } from '../dom.js';

const DAU_PRESETS = [
  { label: '1M DAU', dau: 1_000_000 },
  { label: '10M DAU', dau: 10_000_000 },
  { label: '100M DAU', dau: 100_000_000 }
];

const REQ_PRESETS = [
  { label: '5 req/user', req: 5 },
  { label: '20 req/user', req: 20 },
  { label: '100 req/user', req: 100 }
];

const PEAK_FACTORS = [
  { label: '2x Peak', factor: 2 },
  { label: '3x Peak', factor: 3 },
  { label: '5x Peak', factor: 5 }
];

/** Interactive Back-of-the-Envelope QPS, Peak QPS, Storage, and Bandwidth estimator. */
export function mount(body) {
  let dau = 10_000_000;
  let reqPerUser = 20;
  let peakFactor = 3;

  const dauBtns = DAU_PRESETS.map((p) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { dau = p.dau; refresh(); } }, p.label)
  );
  const reqBtns = REQ_PRESETS.map((p) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { reqPerUser = p.req; refresh(); } }, p.label)
  );
  const peakBtns = PEAK_FACTORS.map((p) =>
    h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { peakFactor = p.factor; refresh(); } }, p.label)
  );

  const qpsEl = h('p', { style: 'font-weight:700;margin:0 0 6px;font-family:var(--font-mono,monospace);font-size:0.92em' });
  const capEl = h('p', { style: 'margin:0;opacity:0.9;font-size:0.92em', 'aria-live': 'polite' });

  function fmt(n) {
    if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
    return String(Math.round(n));
  }

  function refresh() {
    dauBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(DAU_PRESETS[i].dau === dau)));
    reqBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(REQ_PRESETS[i].req === reqPerUser)));
    peakBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(PEAK_FACTORS[i].factor === peakFactor)));

    const totalDaily = dau * reqPerUser;
    const avgQps = Math.round(totalDaily / 100_000); // 86,400s rounded to 100k for mental math
    const peakQps = avgQps * peakFactor;
    const mbps = ((peakQps * 2 * 8) / 1000).toFixed(1); // ~2 KB avg payload
    const dailyGb = Math.round((totalDaily * 500) / 1e9); // ~500 B metadata/log per req

    qpsEl.textContent = `Avg QPS (~10^5 s/day): ${fmt(avgQps)} req/s | Peak (${peakFactor}x): ${fmt(peakQps)} req/s`;
    capEl.textContent = `Est. Peak Egress (~2 KB/req): ${mbps} Mbps | 5-Year Storage (~500 B/req): ${Math.round((dailyGb * 365 * 5) / 1000)} TB`;
  }

  body.replaceChildren(
    h('div', { class: 'lec-controls' },
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Daily active users' }, ...dauBtns),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Requests per user per day' }, ...reqBtns),
      h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Peak multiplier' }, ...peakBtns)
    ),
    h('div', { style: 'padding:12px;border:1px solid var(--border,rgba(128,128,128,0.25));border-radius:8px;margin-top:8px' },
      qpsEl, capEl
    )
  );
  refresh();
  return null;
}
