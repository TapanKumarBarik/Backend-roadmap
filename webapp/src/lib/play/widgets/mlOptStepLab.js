import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive optimizer step-size & conditioning explorer on f(x) = 0.5 * (kappa * x1^2 + x2^2). */
export function mount(body) {
  const state = { kappa: 10, lr: 0.14, method: 'gd' };

  const kVal = h('b');
  const lrVal = h('b');
  const kInput = h('input', { type: 'range', min: 1, max: 20, step: 1, value: '10', 'aria-label': 'Condition number kappa', onInput: () => { state.kappa = +kInput.value; render(); } });
  const lrInput = h('input', { type: 'range', min: 0.02, max: 0.30, step: 0.02, value: '0.14', 'aria-label': 'Learning rate eta', onInput: () => { state.lr = +lrInput.value; render(); } });

  const btnGd = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.method = 'gd'; render(); } }, 'Vanilla GD');
  const btnMom = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.method = 'mom'; render(); } }, 'Momentum (β=0.7)');
  const btnNewt = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.method = 'newton'; render(); } }, 'Newton');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Condition ', kVal), kInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Step ', lrVal), lrInput)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Optimizer'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Optimizer' }, btnGd, btnMom, btnNewt))
  );

  const svg = s('svg', { viewBox: '0 0 520 190', class: 'mlfit__svg', role: 'img' });
  const cells = ['Steps Simulated', 'Final Loss', 'Max Safe η (GD)', 'Regime'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    kVal.textContent = `κ = ${state.kappa}`;
    lrVal.textContent = `η = ${state.lr.toFixed(2)}`;
    btnGd.setAttribute('aria-pressed', String(state.method === 'gd'));
    btnMom.setAttribute('aria-pressed', String(state.method === 'mom'));
    btnNewt.setAttribute('aria-pressed', String(state.method === 'newton'));

    let x1 = 1.0;
    let x2 = 1.0;
    let v1 = 0;
    let v2 = 0;
    const pts = [[x1, x2]];
    const steps = state.method === 'newton' ? 1 : 18;

    for (let t = 0; t < steps; t++) {
      const g1 = state.kappa * x1;
      const g2 = x2;
      if (state.method === 'newton') {
        x1 -= g1 / state.kappa;
        x2 -= g2;
      } else if (state.method === 'mom') {
        v1 = 0.7 * v1 - state.lr * g1;
        v2 = 0.7 * v2 - state.lr * g2;
        x1 += v1;
        x2 += v2;
      } else {
        x1 -= state.lr * g1;
        x2 -= state.lr * g2;
      }
      pts.push([Math.max(-3, Math.min(3, x1)), Math.max(-3, Math.min(3, x2))]);
    }

    const finalLoss = 0.5 * (state.kappa * x1 * x1 + x2 * x2);
    const maxSafe = 2 / state.kappa;
    const diverged = finalLoss > 20 || Number.isNaN(finalLoss);

    cells[0].value.textContent = String(steps);
    cells[1].value.textContent = diverged ? 'Diverged' : finalLoss.toFixed(4);
    cells[2].value.textContent = maxSafe.toFixed(3);
    cells[3].value.textContent = state.method === 'newton' ? '1-Step Exact' : diverged ? 'Oscillating / Unstable' : 'Converging';
    status.textContent = state.method === 'newton'
      ? `Newton preconditions by H⁻¹ and reaches the exact minimum in 1 step regardless of κ=${state.kappa}.`
      : `For κ=${state.kappa}, vanilla GD requires η < 2/κ = ${maxSafe.toFixed(3)} to stay stable.`;

    const px = (x) => 260 + x * 130;
    const py = (y) => 95 - y * 65;
    const pathD = pts.map(([a, b], i) => `${i === 0 ? 'M' : 'L'} ${px(a).toFixed(1)} ${py(b).toFixed(1)}`).join(' ');

    svg.replaceChildren(
      s('ellipse', { cx: 260, cy: 95, rx: 140 / Math.sqrt(state.kappa), ry: 72, fill: 'none', stroke: 'currentColor', 'stroke-opacity': '0.18' }),
      s('ellipse', { cx: 260, cy: 95, rx: 80 / Math.sqrt(state.kappa), ry: 42, fill: 'none', stroke: 'currentColor', 'stroke-opacity': '0.25' }),
      s('circle', { cx: 260, cy: 95, r: 4, fill: '#10b981' }),
      s('path', { d: pathD, fill: 'none', stroke: diverged ? '#ef4444' : '#f59e0b', 'stroke-width': '2' }),
      ...pts.map(([a, b]) => s('circle', { cx: px(a), cy: py(b), r: 3.2, fill: '#3b82f6' }))
    );
  }

  render();
}
