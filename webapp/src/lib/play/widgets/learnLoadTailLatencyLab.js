import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive fan-out tail latency amplification explorer: P(at least 1 slow) = 1 - (1 - p)^N. */
export function mount(body) {
  const state = { fanout: 10, p99Ms: 120 };

  const fVal = h('b');
  const pVal = h('b');
  const fInput = h('input', { type: 'range', min: 1, max: 30, step: 1, value: '10', 'aria-label': 'Parallel fan-out backends N', onInput: () => { state.fanout = +fInput.value; render(); } });
  const pInput = h('input', { type: 'range', min: 20, max: 300, step: 20, value: '120', 'aria-label': 'Single backend p99 latency ms', onInput: () => { state.p99Ms = +pInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Fan-Out ', fVal), fInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Leaf p99 ', pVal), pInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 140', class: 'mlfit__svg', role: 'img' });
  const cells = ['Parallel Calls N', 'P(≥1 Slow Leaf)', 'Est. End-to-End p99', 'Mitigation'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    fVal.textContent = `N = ${state.fanout}`;
    pVal.textContent = `${state.p99Ms} ms`;

    const pSlow = 1 - (0.99 ** state.fanout);
    const e2eP99 = Math.round(state.p99Ms * (1 + 0.12 * Math.log2(state.fanout)));

    cells[0].value.textContent = String(state.fanout);
    cells[1].value.textContent = `${(pSlow * 100).toFixed(1)}%`;
    cells[2].value.textContent = `~${e2eP99} ms`;
    cells[3].value.textContent = state.fanout >= 10 ? 'Hedged Req / Timeout' : 'Standard Timeout';
    status.textContent = `Across ${state.fanout} parallel leaf calls (each 1% slow), ${(pSlow * 100).toFixed(1)}% of parent requests hit at least one p99 tail.`;

    const wP = Math.min(330, pSlow * 900);
    svg.replaceChildren(
      s('text', { x: 18, y: 55, 'font-size': '12', fill: 'currentColor' }, 'Tail Hit Prob'),
      s('rect', { x: 115, y: 39, width: Math.max(8, wP), height: 24, rx: 4, fill: pSlow > 0.15 ? '#ef4444' : pSlow > 0.05 ? '#f59e0b' : '#10b981' }),
      s('text', { x: 123 + Math.max(8, wP), y: 55, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, `${(pSlow * 100).toFixed(1)}%`)
    );
  }

  render();
}
