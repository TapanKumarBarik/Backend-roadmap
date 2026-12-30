import { h, s } from '../dom.js';

export const SHEET = 'ml';

const GRID_4X4 = [
  [1, 4, 2, 0],
  [3, 2, 5, 1],
  [0, 1, 8, 3],
  [2, 6, 1, 4]
];

function pool2x2(mode) {
  const out = [];
  for (let r = 0; r < 4; r += 2) {
    const row = [];
    for (let c = 0; c < 4; c += 2) {
      const vals = [GRID_4X4[r][c], GRID_4X4[r][c + 1], GRID_4X4[r + 1][c], GRID_4X4[r + 1][c + 1]];
      if (mode === 'max') row.push(Math.max(...vals));
      else row.push(vals.reduce((a, b) => a + b, 0) / 4);
    }
    out.push(row);
  }
  return out;
}

/** Interactive 2x2 Max vs Average Pooling and ResNet vs Plain gradient survival explorer. */
export function mount(body) {
  const state = { pool: 'max', arch: 'resnet', depth: 12 };

  const btnMax = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.pool = 'max'; render(); } }, '2×2 Max Pool');
  const btnAvg = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.pool = 'avg'; render(); } }, '2×2 Avg Pool');
  const btnPlain = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.arch = 'plain'; render(); } }, 'Plain');
  const btnResnet = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.arch = 'resnet'; render(); } }, 'ResNet (+x)');

  const dVal = h('b');
  const dInput = h('input', {
    type: 'range',
    min: 2,
    max: 24,
    step: 2,
    value: '12',
    'aria-label': 'Network depth',
    onInput: () => { state.depth = +dInput.value; render(); }
  });

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Pooling'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Pooling type' }, btnMax, btnAvg)),
    h('div', { class: 'lec-field' }, h('span', {}, 'Blocks'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Skip connections' }, btnPlain, btnResnet)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Depth ', dVal), dInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 175', class: 'mlfit__svg', role: 'img' });
  const cells = ['2×2 Pooled', 'Receptive Field', 'Skip Highway', 'Grad @ Layer 1'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    btnMax.setAttribute('aria-pressed', String(state.pool === 'max'));
    btnAvg.setAttribute('aria-pressed', String(state.pool === 'avg'));
    btnPlain.setAttribute('aria-pressed', String(state.arch === 'plain'));
    btnResnet.setAttribute('aria-pressed', String(state.arch === 'resnet'));
    dVal.textContent = `L = ${state.depth}`;

    const pooled = pool2x2(state.pool);
    const flatPool = pooled.flat().map((v) => (state.pool === 'max' ? String(v) : v.toFixed(1))).join(', ');
    const gradSurv = state.arch === 'resnet' ? 1.0 : 0.78 ** state.depth;

    cells[0].value.textContent = `[${flatPool}]`;
    cells[1].value.textContent = `${1 + state.depth * 2}×${1 + state.depth * 2}`;
    cells[2].value.textContent = state.arch === 'resnet' ? 'Active (1 + ∂F/∂x)' : 'None (∏ ∂F/∂x)';
    cells[3].value.textContent = gradSurv < 0.001 ? '<0.001' : gradSurv.toFixed(3);
    status.textContent = `${state.pool === 'max' ? 'Max' : 'Avg'} pooling outputs [${flatPool}]. ${state.arch === 'resnet' ? 'ResNet skip' : 'Plain'} at depth ${state.depth} retains ${gradSurv < 0.001 ? '<0.1%' : `${(gradSurv * 100).toFixed(1)}%`} gradient at Layer 1.`;

    const nodes = [
      s('text', { x: 18, y: 18, 'font-size': '11', fill: 'currentColor' }, '4×4 Input → 2×2 Pool'),
      s('text', { x: 268, y: 18, 'font-size': '11', fill: 'currentColor' }, `Gradient Survival (L=${state.depth})`)
    ];

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const pr = Math.floor(r / 2);
        const pc = Math.floor(c / 2);
        const isMax = state.pool === 'max' && GRID_4X4[r][c] === pooled[pr][pc];
        const x = 18 + c * 30;
        const y = 30 + r * 30;
        nodes.push(
          s('rect', { x, y, width: 28, height: 28, rx: 3, fill: isMax ? '#10b981' : '#3b82f6', 'fill-opacity': isMax ? '0.30' : '0.10', stroke: 'currentColor', 'stroke-opacity': '0.25' }),
          s('text', { x: x + 14, y: y + 18, 'text-anchor': 'middle', 'font-size': '11', 'font-weight': isMax ? '700' : '400', fill: 'currentColor' }, String(GRID_4X4[r][c]))
        );
      }
    }

    nodes.push(s('text', { x: 148, y: 95, 'font-size': '16', fill: 'currentColor' }, '→'));

    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const x = 172 + c * 36;
        const y = 58 + r * 36;
        nodes.push(
          s('rect', { x, y, width: 34, height: 34, rx: 4, fill: '#10b981', 'fill-opacity': '0.22', stroke: '#10b981', 'stroke-width': '1.4' }),
          s('text', { x: x + 17, y: y + 21, 'text-anchor': 'middle', 'font-size': '12', 'font-weight': '600', fill: 'currentColor' }, state.pool === 'max' ? String(pooled[r][c]) : pooled[r][c].toFixed(1))
        );
      }
    }

    const barW = Math.max(4, (220 / state.depth) - 3);
    for (let l = 0; l < state.depth; l++) {
      const g = state.arch === 'resnet' ? 1.0 : 0.78 ** (state.depth - 1 - l);
      const hPx = Math.max(3, g * 110);
      const x = 268 + l * (barW + 3);
      nodes.push(s('rect', { x, y: 148 - hPx, width: barW, height: hPx, rx: 2, fill: state.arch === 'resnet' ? '#10b981' : g < 0.2 ? '#ef4444' : '#f59e0b' }));
    }
    nodes.push(s('line', { x1: 264, y1: 148, x2: 505, y2: 148, stroke: 'currentColor', 'stroke-opacity': '0.25' }));

    svg.replaceChildren(...nodes);
  }

  render();
}
