import { h, s } from '../dom.js';

export const SHEET = 'ml';

const BATCH = [
  [2.0, 0.5, -1.0, 3.5],
  [0.0, 1.5, 2.5, -0.5]
];
const MASK_RANKS = [
  [0.15, 0.65, 0.25, 0.55],
  [0.45, 0.05, 0.35, 0.75]
];

function normalizeBatch(normType) {
  const rows = BATCH.length;
  const cols = BATCH[0].length;
  const out = BATCH.map((r) => [...r]);
  const eps = 1e-5;

  if (normType === 'bn') {
    for (let c = 0; c < cols; c++) {
      const mean = (BATCH[0][c] + BATCH[1][c]) / rows;
      const varc = ((BATCH[0][c] - mean) ** 2 + (BATCH[1][c] - mean) ** 2) / rows;
      const std = Math.sqrt(varc + eps);
      for (let r = 0; r < rows; r++) out[r][c] = (BATCH[r][c] - mean) / std;
    }
    return { out, axisLabel: 'Across Batch (col)', statMean: '0.00 (per col)', statStd: '1.00 (per col)' };
  }

  if (normType === 'ln') {
    for (let r = 0; r < rows; r++) {
      const mean = BATCH[r].reduce((a, b) => a + b, 0) / cols;
      const varr = BATCH[r].reduce((a, b) => a + (b - mean) ** 2, 0) / cols;
      const std = Math.sqrt(varr + eps);
      for (let c = 0; c < cols; c++) out[r][c] = (BATCH[r][c] - mean) / std;
    }
    return { out, axisLabel: 'Per Sample (row)', statMean: '0.00 (per row)', statStd: '1.00 (per row)' };
  }

  // RMSNorm: scale by RMS only, no mean centering
  for (let r = 0; r < rows; r++) {
    const ms = BATCH[r].reduce((a, b) => a + b * b, 0) / cols;
    const rms = Math.sqrt(ms + eps);
    for (let c = 0; c < cols; c++) out[r][c] = BATCH[r][c] / rms;
  }
  const row0Mean = out[0].reduce((a, b) => a + b, 0) / cols;
  return { out, axisLabel: 'Per Sample (RMS)', statMean: `${row0Mean.toFixed(2)} (uncentered)`, statStd: 'RMS = 1.00' };
}

/** Interactive BatchNorm vs LayerNorm vs RMSNorm and Inverted Dropout explorer on a 2x4 batch. */
export function mount(body) {
  const state = { norm: 'ln', mode: 'train', drop: 0.3 };

  const btnBn = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.norm = 'bn'; render(); } }, 'BatchNorm');
  const btnLn = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.norm = 'ln'; render(); } }, 'LayerNorm');
  const btnRms = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.norm = 'rms'; render(); } }, 'RMSNorm');

  const btnTrain = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'train'; render(); } }, 'Train');
  const btnEval = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'eval'; render(); } }, 'Eval');

  const pVal = h('b');
  const pInput = h('input', {
    type: 'range',
    min: 0,
    max: 0.7,
    step: 0.1,
    value: '0.3',
    'aria-label': 'Dropout probability p',
    onInput: () => { state.drop = +pInput.value; render(); }
  });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Norm'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Normalization layer' }, btnBn, btnLn, btnRms)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Mode'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Train or Eval mode' }, btnTrain, btnEval)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Dropout ', pVal), pInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['Norm Axis', 'Mean / Center', 'Dropout Scale', 'Active Neurons'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnBn.setAttribute('aria-pressed', String(state.norm === 'bn'));
    btnLn.setAttribute('aria-pressed', String(state.norm === 'ln'));
    btnRms.setAttribute('aria-pressed', String(state.norm === 'rms'));
    btnTrain.setAttribute('aria-pressed', String(state.mode === 'train'));
    btnEval.setAttribute('aria-pressed', String(state.mode === 'eval'));
    pVal.textContent = `p = ${state.drop.toFixed(1)}`;

    const { out, axisLabel, statMean } = normalizeBatch(state.norm);
    const invScale = state.mode === 'train' && state.drop < 1 ? 1 / (1 - state.drop) : 1.0;

    let activeCount = 0;
    const nodes = [
      s('text', { x: 24, y: 24, 'font-size': '11', fill: 'currentColor' }, '2×4 Batch Activations after Norm + Dropout:')
    ];

    for (let r = 0; r < 2; r++) {
      nodes.push(s('text', { x: 24, y: 66 + r * 58, 'font-size': '11', fill: 'currentColor' }, `Sample ${r}`));
      for (let c = 0; c < 4; c++) {
        const dropped = state.mode === 'train' && MASK_RANKS[r][c] < state.drop - 1e-6;
        if (!dropped) activeCount++;
        const val = dropped ? 0 : out[r][c] * invScale;
        const x = 95 + c * 102;
        const y = 38 + r * 58;
        const fill = dropped ? '#9ca3af' : val >= 0 ? '#10b981' : '#3b82f6';

        nodes.push(
          s('rect', { x, y, width: 88, height: 42, rx: 6, fill, 'fill-opacity': dropped ? '0.18' : '0.22', stroke: fill, 'stroke-width': '1.5' }),
          s('text', { x: x + 44, y: y + 25, 'text-anchor': 'middle', 'font-size': '13', 'font-weight': '600', fill: 'currentColor' }, dropped ? '0.00 (drop)' : val.toFixed(2))
        );
      }
    }

    svg.replaceChildren(...nodes);

    cells[0].value.textContent = axisLabel;
    cells[1].value.textContent = statMean;
    cells[2].value.textContent = state.mode === 'train' ? `${invScale.toFixed(2)}× (1/(1−p))` : '1.00× (Eval)';
    cells[3].value.textContent = `${activeCount} / 8`;
    status.textContent = `${state.norm.toUpperCase()} in ${state.mode} mode (p=${state.drop.toFixed(1)}): ${activeCount}/8 neurons active, inverted-dropout scale ${invScale.toFixed(2)}×.`;
  }

  render();
}
