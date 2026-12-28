import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Canary progressive delivery & automated SLO rollback explorer. */
export function mount(body) {
  const state = { weight: 20, errPct: 0.2 };

  const wVal = h('b');
  const eVal = h('b');
  const wInput = h('input', { type: 'range', min: 5, max: 100, step: 5, value: '20', 'aria-label': 'Canary traffic percentage', onInput: () => { state.weight = +wInput.value; render(); } });
  const eInput = h('input', { type: 'range', min: 0.1, max: 4.0, step: 0.1, value: '0.2', 'aria-label': 'Canary 5xx error rate percent', onInput: () => { state.errPct = +eInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Canary Weight ', wVal), wInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Canary 5xx (SLO 1.0%) ', eVal), eInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 145', class: 'mlfit__svg', role: 'img' });
  const cells = ['Stable Share', 'Canary Share', 'Blended 5xx', 'Gate Decision'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    wVal.textContent = `${state.weight}%`;
    eVal.textContent = `${state.errPct.toFixed(1)}%`;

    const stablePct = 100 - state.weight;
    const blended = (stablePct * 0.1 + state.weight * state.errPct) / 100;
    const rollback = state.errPct > 1.0;

    cells[0].value.textContent = `${stablePct}%`;
    cells[1].value.textContent = `${state.weight}%`;
    cells[2].value.textContent = `${blended.toFixed(2)}%`;
    cells[3].value.textContent = rollback ? 'ABORT & ROLLBACK' : 'PROMOTE';
    status.textContent = rollback
      ? `Canary 5xx (${state.errPct.toFixed(1)}%) breached the 1.0% threshold — Argo Rollouts aborts and shifts 100% back to Stable.`
      : `Canary 5xx (${state.errPct.toFixed(1)}%) is within 1.0% SLO — safe to advance toward 100%.`;

    const wS = (stablePct / 100) * 440;
    const wC = (state.weight / 100) * 440;
    svg.replaceChildren(
      s('rect', { x: 36, y: 48, width: wS, height: 32, rx: 4, fill: '#3b82f6' }),
      s('rect', { x: 36 + wS, y: 48, width: wC, height: 32, rx: 4, fill: rollback ? '#ef4444' : '#10b981' }),
      s('text', { x: 36, y: 110, 'font-size': '12', fill: 'currentColor' }, `Blue = Stable (${stablePct}%) · ${rollback ? 'Red' : 'Green'} = Canary (${state.weight}%)`)
    );
  }

  render();
}
