import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive Confounding & Backdoor Adjustment Explorer (true causal effect tau = +2.0). */
export function mount(body) {
  const state = { adjusted: false, confounder: 3.0 };

  const btnNaive = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.adjusted = false; render(); } }, 'Naive Diff (Confounded)');
  const btnAdj = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.adjusted = true; render(); } }, 'Backdoor Stratified ATE');
  const cVal = h('b');
  const cInput = h('input', { type: 'range', min: 0, max: 6, step: 0.5, value: '3.0', 'aria-label': 'Confounder severity bias', onInput: () => { state.confounder = +cInput.value; render(); } });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Estimator'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Causal estimator' }, btnNaive, btnAdj)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Confounder Bias ', cVal), cInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 165', class: 'mlfit__svg', role: 'img' });
  const cells = ['True Causal ATE', 'Estimated Effect', 'Bias', 'Sign Flip?'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnNaive.setAttribute('aria-pressed', String(!state.adjusted));
    btnAdj.setAttribute('aria-pressed', String(state.adjusted));
    cVal.textContent = `−${state.confounder.toFixed(1)}`;

    const trueAte = 2.0;
    const est = state.adjusted ? trueAte : trueAte - state.confounder;
    const bias = est - trueAte;
    const flipped = est < 0;

    cells[0].value.textContent = `+${trueAte.toFixed(2)}`;
    cells[1].value.textContent = `${est >= 0 ? '+' : ''}${est.toFixed(2)}`;
    cells[2].value.textContent = `${bias >= 0 ? '+' : ''}${bias.toFixed(2)}`;
    cells[3].value.textContent = flipped ? 'Yes (Simpson)' : 'No';
    status.textContent = state.adjusted
      ? `Stratifying on the confounder blocks the backdoor path T ← U → Y and recovers the true ATE (+2.00).`
      : `Without adjustment, sicker users receive treatment T=1 more often, pulling the naive estimate to ${est.toFixed(2)}.`;

    const zeroX = 260;
    const scale = 32;
    const drawBar = (val, y, color, label) => {
      const w = Math.abs(val) * scale;
      const x = val >= 0 ? zeroX : zeroX - w;
      return s('g', {},
        s('text', { x: 16, y: y + 15, 'font-size': '12', fill: 'currentColor' }, label),
        s('rect', { x, y, width: Math.max(4, w), height: 22, rx: 4, fill: color }),
        s('text', { x: val >= 0 ? x + w + 8 : x - 44, y: y + 15, 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, `${val >= 0 ? '+' : ''}${val.toFixed(2)}`)
      );
    };

    svg.replaceChildren(
      s('line', { x1: zeroX, y1: 15, x2: zeroX, y2: 145, stroke: 'currentColor', 'stroke-opacity': '0.35', 'stroke-dasharray': '4 3' }),
      drawBar(trueAte, 36, '#10b981', 'True Causal ATE'),
      drawBar(est, 92, state.adjusted ? '#3b82f6' : flipped ? '#ef4444' : '#f59e0b', state.adjusted ? 'Adjusted ATE' : 'Naive Diff')
    );
  }

  render();
}
