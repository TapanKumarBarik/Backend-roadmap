import { h, s } from '../dom.js';

export const SHEET = 'ml';

/** Interactive depth & initialization gradient flow explorer: Naive vs Xavier vs Kaiming He. */
export function mount(body) {
  const state = { depth: 10, init: 'kaiming', act: 'relu' };

  const dVal = h('b');
  const dInput = h('input', { type: 'range', min: 2, max: 20, step: 1, value: '10', 'aria-label': 'Network depth L', onInput: () => { state.depth = +dInput.value; render(); } });

  const btnSmall = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.init = 'small'; render(); } }, 'Small (σ=0.05)');
  const btnXavier = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.init = 'xavier'; render(); } }, 'Xavier (1/n)');
  const btnKaiming = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.init = 'kaiming'; render(); } }, 'Kaiming (2/n)');

  const btnRelu = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.act = 'relu'; render(); } }, 'ReLU');
  const btnTanh = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.act = 'tanh'; render(); } }, 'Tanh');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Depth ', dVal), dInput)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Init'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Weight initialization' }, btnSmall, btnXavier, btnKaiming)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Activation'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Activation function' }, btnRelu, btnTanh))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['Depth L', 'Gain / Layer', 'Final Act. Std', 'Gradient Health'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    dVal.textContent = `L = ${state.depth}`;
    btnSmall.setAttribute('aria-pressed', String(state.init === 'small'));
    btnXavier.setAttribute('aria-pressed', String(state.init === 'xavier'));
    btnKaiming.setAttribute('aria-pressed', String(state.init === 'kaiming'));
    btnRelu.setAttribute('aria-pressed', String(state.act === 'relu'));
    btnTanh.setAttribute('aria-pressed', String(state.act === 'tanh'));

    // Per-layer variance multiplier across width n=256
    let mult = 1.0;
    if (state.init === 'small') mult = state.act === 'relu' ? 0.32 : 0.45;
    else if (state.init === 'xavier') mult = state.act === 'relu' ? 0.50 : 0.96;
    else mult = state.act === 'relu' ? 1.00 : 1.38;

    const stds = [1.0];
    for (let l = 1; l <= state.depth; l++) {
      stds.push(Math.min(8.0, stds[l - 1] * Math.sqrt(mult)));
    }
    const finalStd = stds[stds.length - 1];
    const health = finalStd < 0.15 ? 'Vanishing' : finalStd > 2.5 ? 'Exploding' : 'Healthy (~1.0)';

    cells[0].value.textContent = String(state.depth);
    cells[1].value.textContent = `${Math.sqrt(mult).toFixed(2)}×`;
    cells[2].value.textContent = finalStd < 0.001 ? '<0.001' : finalStd.toFixed(3);
    cells[3].value.textContent = health;
    status.textContent = `${state.init.toUpperCase()} + ${state.act.toUpperCase()} at depth ${state.depth}: final layer std = ${finalStd.toFixed(3)} (${health}).`;

    const barW = Math.max(12, 420 / (state.depth + 1) - 4);
    svg.replaceChildren(
      s('line', { x1: 36, y1: 145, x2: 495, y2: 145, stroke: 'currentColor', 'stroke-opacity': '0.25' }),
      ...stds.map((sd, idx) => {
        const hPx = Math.min(125, Math.max(3, sd * 62));
        const x = 40 + idx * (barW + 4);
        const color = sd < 0.2 ? '#ef4444' : sd > 2.0 ? '#f59e0b' : '#10b981';
        return s('rect', { x, y: 145 - hPx, width: barW, height: hPx, rx: 2, fill: color });
      }),
      s('text', { x: 40, y: 164, 'font-size': '11', fill: 'currentColor' }, 'Layer 0 (std=1.0)  →  Layer ' + state.depth)
    );
  }

  render();
}
