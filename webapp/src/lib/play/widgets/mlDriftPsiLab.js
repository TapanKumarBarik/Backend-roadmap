import { h, s } from '../dom.js';

export const SHEET = 'ml';

const BASE = [0.20, 0.20, 0.20, 0.20, 0.20];

/** Interactive PSI drift detector: shift production distribution and watch PSI cross 0.10 and 0.25. */
export function mount(body) {
  const state = { shift: 0.25 };

  const shiftVal = h('b');
  const shiftInput = h('input', {
    type: 'range', min: 0, max: 0.8, step: 0.05, value: '0.25',
    'aria-label': 'Production distribution shift',
    onInput: () => { state.shift = +shiftInput.value; render(); }
  });
  const controls = h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Covariate Shift ', shiftVal), shiftInput));

  const svg = s('svg', { viewBox: '0 0 520 185', class: 'mlfit__svg', role: 'img' });
  const cells = ['PSI', 'Max Bin Δ', 'Severity', 'Action'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    shiftVal.textContent = `${(state.shift * 100).toFixed(0)}%`;

    const raw = [
      Math.max(0.01, 0.20 - 0.18 * state.shift),
      Math.max(0.02, 0.20 - 0.10 * state.shift),
      0.20,
      0.20 + 0.10 * state.shift,
      0.20 + 0.18 * state.shift
    ];
    const sum = raw.reduce((a, b) => a + b, 0);
    const prod = raw.map((x) => x / sum);

    let psi = 0;
    let maxDiff = 0;
    for (let i = 0; i < 5; i++) {
      psi += (prod[i] - BASE[i]) * Math.log(prod[i] / BASE[i]);
      maxDiff = Math.max(maxDiff, Math.abs(prod[i] - BASE[i]));
    }

    const severity = psi < 0.10 ? 'No Drift' : psi < 0.25 ? 'Moderate' : 'Major Drift';
    const action = psi < 0.10 ? 'Monitor' : psi < 0.25 ? 'Investigate' : 'Retrain / Alert';

    cells[0].value.textContent = psi.toFixed(3);
    cells[1].value.textContent = `${(maxDiff * 100).toFixed(1)}%`;
    cells[2].value.textContent = severity;
    cells[3].value.textContent = action;
    status.textContent = `PSI = ${psi.toFixed(3)} (${severity}). Standard thresholds: <0.10 stable, 0.10–0.25 moderate, ≥0.25 significant drift.`;

    svg.replaceChildren(
      ...BASE.map((b, i) => {
        const x = 48 + i * 92;
        const hBase = b * 320;
        const hProd = prod[i] * 320;
        return s('g', {},
          s('rect', { x, y: 155 - hBase, width: 28, height: hBase, rx: 3, fill: '#3b82f6', 'fill-opacity': '0.75' }),
          s('rect', { x: x + 32, y: 155 - hProd, width: 28, height: hProd, rx: 3, fill: psi >= 0.25 ? '#ef4444' : '#f59e0b', 'fill-opacity': '0.85' }),
          s('text', { x: x + 30, y: 172, 'text-anchor': 'middle', 'font-size': '11', fill: 'currentColor' }, `Bin ${i + 1}`)
        );
      }),
      s('text', { x: 48, y: 20, 'font-size': '11', fill: '#3b82f6' }, '■ Baseline (20% each)'),
      s('text', { x: 200, y: 20, 'font-size': '11', fill: psi >= 0.25 ? '#ef4444' : '#f59e0b' }, '■ Production')
    );
  }

  render();
}
