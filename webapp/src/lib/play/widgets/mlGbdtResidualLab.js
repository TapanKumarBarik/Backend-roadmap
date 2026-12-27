import { h, s } from '../dom.js';

export const SHEET = 'ml';

const DATA = [
  { x: 1, y: 2.0 }, { x: 2, y: 3.1 }, { x: 3, y: 6.2 }, { x: 4, y: 7.0 },
  { x: 5, y: 7.4 }, { x: 6, y: 4.1 }, { x: 7, y: 3.5 }, { x: 8, y: 2.2 }
];

function fitStump(residuals) {
  let bestCut = 1.5;
  let bestL = 0;
  let bestR = 0;
  let bestSse = Infinity;
  for (let i = 0; i < DATA.length - 1; i++) {
    const cut = (DATA[i].x + DATA[i + 1].x) / 2;
    const lVals = residuals.slice(0, i + 1);
    const rVals = residuals.slice(i + 1);
    const mL = lVals.reduce((a, b) => a + b, 0) / lVals.length;
    const mR = rVals.reduce((a, b) => a + b, 0) / rVals.length;
    const sse = lVals.reduce((a, v) => a + (v - mL) ** 2, 0) + rVals.reduce((a, v) => a + (v - mR) ** 2, 0);
    if (sse < bestSse) {
      bestSse = sse;
      bestCut = cut;
      bestL = mL;
      bestR = mR;
    }
  }
  return { cut: bestCut, left: bestL, right: bestR };
}

/** Interactive GBDT residual fitting stepper: step rounds 0..8 and tune learning rate eta. */
export function mount(body) {
  const state = { round: 2, eta: 0.4 };

  const roundVal = h('b');
  const etaVal = h('b');
  const roundInput = h('input', {
    type: 'range', min: 0, max: 8, step: 1, value: String(state.round),
    'aria-label': 'Boosting rounds',
    onInput: () => { state.round = +roundInput.value; render(); }
  });
  const etaInput = h('input', {
    type: 'range', min: 0.1, max: 1.0, step: 0.1, value: String(state.eta),
    'aria-label': 'Learning rate eta',
    onInput: () => { state.eta = +etaInput.value; render(); }
  });
  const sliders = h('div', { class: 'lec-controls' },
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Rounds ', roundVal), roundInput)),
    h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Learning rate ', etaVal), etaInput))
  );

  const svg = s('svg', { viewBox: '0 0 520 220', class: 'mlfit__svg', role: 'img' });
  const cells = ['Base F0', 'RMSE', 'Max |Residual|', 'Last Stump Cut'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(sliders, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    roundVal.textContent = `M = ${state.round}`;
    etaVal.textContent = `η = ${state.eta.toFixed(1)}`;

    const f0 = DATA.reduce((a, d) => a + d.y, 0) / DATA.length;
    const preds = DATA.map(() => f0);
    let lastCut = '—';
    for (let m = 0; m < state.round; m++) {
      const res = DATA.map((d, i) => d.y - preds[i]);
      const stump = fitStump(res);
      lastCut = `x ≤ ${stump.cut.toFixed(1)}`;
      for (let i = 0; i < DATA.length; i++) {
        preds[i] += state.eta * (DATA[i].x <= stump.cut ? stump.left : stump.right);
      }
    }

    const res = DATA.map((d, i) => d.y - preds[i]);
    const rmse = Math.sqrt(res.reduce((a, r) => a + r * r, 0) / DATA.length);
    const maxRes = Math.max(...res.map((r) => Math.abs(r)));

    cells[0].value.textContent = f0.toFixed(2);
    cells[1].value.textContent = rmse.toFixed(3);
    cells[2].value.textContent = maxRes.toFixed(3);
    cells[3].value.textContent = lastCut;
    status.textContent = `After ${state.round} trees at η=${state.eta.toFixed(1)}: RMSE = ${rmse.toFixed(3)}, max residual = ${maxRes.toFixed(3)}.`;

    const px = (x) => 42 + ((x - 0.5) / 8.0) * 450;
    const py = (y) => 195 - ((y - 0.5) / 8.0) * 170;
    const pathD = DATA.map((d, i) => `${i === 0 ? 'M' : 'L'} ${px(d.x).toFixed(1)} ${py(preds[i]).toFixed(1)}`).join(' ');

    svg.replaceChildren(
      s('line', { x1: 42, y1: 195, x2: 492, y2: 195, stroke: 'currentColor', 'stroke-opacity': '0.25' }),
      s('path', { d: pathD, fill: 'none', stroke: '#f59e0b', 'stroke-width': '2.5' }),
      ...DATA.map((d, i) => s('line', {
        x1: px(d.x), y1: py(d.y), x2: px(d.x), y2: py(preds[i]),
        stroke: '#ef4444', 'stroke-width': '1.5', 'stroke-dasharray': '3 3'
      })),
      ...DATA.map((d) => s('circle', { cx: px(d.x), cy: py(d.y), r: 5.5, fill: '#3b82f6' })),
      ...DATA.map((d, i) => s('circle', { cx: px(d.x), cy: py(preds[i]), r: 4, fill: '#f59e0b' }))
    );
  }

  render();
}
