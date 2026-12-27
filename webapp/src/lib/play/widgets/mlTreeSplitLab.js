import { h, s } from '../dom.js';

export const SHEET = 'ml';

const PTS = [
  { x: 1.2, y: 0 }, { x: 1.8, y: 0 }, { x: 2.3, y: 0 }, { x: 2.9, y: 1 },
  { x: 3.4, y: 0 }, { x: 3.9, y: 1 }, { x: 4.5, y: 1 }, { x: 5.1, y: 1 },
  { x: 5.6, y: 0 }, { x: 6.2, y: 1 }, { x: 6.8, y: 1 }, { x: 7.4, y: 1 }
];

function impurity(counts, mode) {
  const n = counts[0] + counts[1];
  if (n === 0) return 0;
  const p0 = counts[0] / n;
  const p1 = counts[1] / n;
  if (mode === 'gini') return 1 - (p0 * p0 + p1 * p1);
  let e = 0;
  if (p0 > 0) e -= p0 * Math.log2(p0);
  if (p1 > 0) e -= p1 * Math.log2(p1);
  return e;
}

/** Interactive decision tree split explorer: slide threshold theta and compare Gini vs Entropy gain. */
export function mount(body) {
  const state = { theta: 3.65, mode: 'gini' };

  const thetaVal = h('b');
  const slider = h('input', {
    type: 'range', min: 1.0, max: 7.6, step: 0.05, value: String(state.theta),
    'aria-label': 'Split threshold theta',
    onInput: () => { state.theta = +slider.value; render(); }
  });
  const sliderWrap = h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, 'Threshold ', thetaVal), slider));

  const btnGini = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'gini'; render(); } }, 'Gini');
  const btnEnt = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.mode = 'entropy'; render(); } }, 'Entropy');
  const controls = h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, 'Criterion'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Impurity criterion' }, btnGini, btnEnt)));

  const svg = s('svg', { viewBox: '0 0 520 190', class: 'mlfit__svg', role: 'img' });
  const labels = ['Parent Impurity', 'Left Child', 'Right Child', 'Information Gain'];
  const cells = labels.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(sliderWrap, controls, h('div', { class: 'mlfit__stage' }, svg), grid, status);

  function render() {
    thetaVal.textContent = `θ = ${state.theta.toFixed(2)}`;
    btnGini.setAttribute('aria-pressed', String(state.mode === 'gini'));
    btnEnt.setAttribute('aria-pressed', String(state.mode === 'entropy'));

    const left = [0, 0];
    const right = [0, 0];
    for (const p of PTS) {
      if (p.x <= state.theta) left[p.y]++;
      else right[p.y]++;
    }
    const n = PTS.length;
    const nL = left[0] + left[1];
    const nR = right[0] + right[1];
    const parentCounts = [left[0] + right[0], left[1] + right[1]];
    const iP = impurity(parentCounts, state.mode);
    const iL = impurity(left, state.mode);
    const iR = impurity(right, state.mode);
    const gain = iP - ((nL / n) * iL + (nR / n) * iR);

    cells[0].value.textContent = iP.toFixed(3);
    cells[1].value.textContent = `${iL.toFixed(3)} (n=${nL})`;
    cells[2].value.textContent = `${iR.toFixed(3)} (n=${nR})`;
    cells[3].value.textContent = gain.toFixed(3);
    status.textContent = `Left: ${left[0]} neg, ${left[1]} pos · Right: ${right[0]} neg, ${right[1]} pos · Gain = ${gain.toFixed(3)}`;

    const px = (x) => 36 + ((x - 0.8) / 7.0) * 450;
    const xCut = px(state.theta);
    svg.replaceChildren(
      s('rect', { x: 36, y: 20, width: Math.max(0, xCut - 36), height: 120, fill: '#3b82f6', 'fill-opacity': '0.08' }),
      s('rect', { x: xCut, y: 20, width: Math.max(0, 486 - xCut), height: 120, fill: '#f59e0b', 'fill-opacity': '0.08' }),
      s('line', { x1: 36, y1: 140, x2: 486, y2: 140, stroke: 'currentColor', 'stroke-opacity': '0.3' }),
      s('line', { x1: xCut, y1: 16, x2: xCut, y2: 144, stroke: '#ef4444', 'stroke-width': '2', 'stroke-dasharray': '5 4' }),
      s('text', { x: xCut, y: 12, 'text-anchor': 'middle', fill: '#ef4444', 'font-size': '11', 'font-weight': '600' }, `θ=${state.theta.toFixed(2)}`),
      ...PTS.map((p) => s('circle', {
        cx: px(p.x),
        cy: p.y === 1 ? 56 : 104,
        r: 7,
        fill: p.y === 1 ? '#10b981' : '#6366f1',
        stroke: 'var(--bg, #fff)',
        'stroke-width': '1.5'
      })),
      s('text', { x: 40, y: 60, 'font-size': '11', fill: 'currentColor', 'fill-opacity': '0.7' }, 'y = 1'),
      s('text', { x: 40, y: 108, 'font-size': '11', fill: 'currentColor', 'fill-opacity': '0.7' }, 'y = 0')
    );
  }

  render();
}
