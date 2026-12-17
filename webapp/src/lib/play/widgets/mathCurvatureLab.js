import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { START, bestStep, classify, eigen, f, hessian, path, stepLimit, stepsToShrink } from '../ml/m2Curvature.js';

export const SHEET = 'ml';
const T = PLAY_ML.m2curve;

const W = 520;
const H = 300;
const SIZE = 260;
const CX = 260;
const CY = 150;
const RANGE = 1.2;
const GRID = 26;
const px = (x) => CX + (x / RANGE) * (SIZE / 2);
const py = (y) => CY - (y / RANGE) * (SIZE / 2);
const PRESETS = [['bowl', 2, 2, 0, 50], ['valley', 100, 1, 0, 90], ['tilted', 100, 1, 30, 90], ['saddle', 2, -2, 0, 50], ['ridge', 2, 0, 0, 50]];

const num = (x) => (Number.isFinite(x) ? String(Number(x.toPrecision(3))).replace('-', '−') : '∞');

/** Choose the two curvatures of a bowl and how it is turned, and watch the Hessian, its eigenvalues, the kind of stationary point and gradient descent at a step you choose as a share of the safe limit. */
export function mount(body) {
  const state = { a: 100, b: 1, angle: 0, pct: 90 };

  const slider = (key, label, lo, hi, step) => {
    const value = h('b');
    const input = h('input', { type: 'range', min: lo, max: hi, step, value: state[key], 'aria-label': label, onInput: () => { state[key] = +input.value; render(); } });
    return { value, input, key, label, node: h('label', {}, h('span', {}, label, ' ', value), input) };
  };
  const sliders = [slider('a', T.a, -5, 100, 0.5), slider('b', T.b, -5, 100, 0.5), slider('angle', T.angle, 0, 90, 1), slider('pct', T.pct, 1, 130, 1)];
  const presets = PRESETS.map(([key, a, b, angle, pct]) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { Object.assign(state, { a, b, angle, pct }); render(); } }, T.presets[key]));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlcv__svg', role: 'img', 'aria-label': T.label });
  const grid = h('div', { class: 'mlfit__grid4 mlcv__grid' }, ...T.cells.map((c) => h('div', { class: 'mlfit__cell' }, h('span', {}, c), h('b'))));
  const cellValues = [...grid.querySelectorAll('b')];
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-controls' }, ...presets), h('div', { class: 'mlgd__eta mlcv__sliders' }, ...sliders.map((x) => x.node)),
    h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  function render() {
    for (const sl of sliders) {
      sl.input.value = state[sl.key];
      sl.value.textContent = sl.key === 'angle' ? `${state.angle}°` : sl.key === 'pct' ? `${state.pct}%` : num(state[sl.key]);
      sl.input.setAttribute('aria-valuetext', `${sl.label} ${sl.value.textContent}`);
    }
    const Hm = hessian(state.a, state.b, state.angle);
    const [lo, hi] = eigen(Hm);
    const kind = classify(lo, hi);
    const limit = stepLimit(hi);
    const eta = limit ? (limit * state.pct) / 100 : 0.05;
    const pts = path(Hm, eta, 60);

    // the value of f over the window: orange above zero, red below, stronger where |f| is larger
    const cells = [];
    let top = 0;
    const vals = [];
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID; j++) {
        const x = -RANGE + ((i + 0.5) * 2 * RANGE) / GRID;
        const y = -RANGE + ((j + 0.5) * 2 * RANGE) / GRID;
        const v = f(Hm, [x, y]);
        vals.push([x, y, v]);
        top = Math.max(top, Math.abs(v));
      }
    }
    const cw = SIZE / GRID;
    for (const [x, y, v] of vals) {
      const level = top === 0 ? 0 : Math.sqrt(Math.abs(v) / top);
      cells.push(s('rect', { class: v >= 0 ? 'mlcv__pos' : 'mlcv__neg', x: px(x) - cw / 2, y: py(y) - cw / 2, width: cw, height: cw, 'shape-rendering': 'crispEdges', 'fill-opacity': (0.08 + 0.7 * level).toFixed(2) }));
    }
    svg.replaceChildren(...cells, s('rect', { class: 'mlcv__frame', x: CX - SIZE / 2, y: CY - SIZE / 2, width: SIZE, height: SIZE }));
    const inside = pts.filter((p) => Math.abs(p[0]) <= RANGE && Math.abs(p[1]) <= RANGE);
    svg.append(s('polyline', { class: 'mlcv__path', points: inside.map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(' ') }),
      s('circle', { class: 'mlcv__start', cx: px(START[0]), cy: py(START[1]), r: 5 }), s('circle', { class: 'mlcv__origin', cx: px(0), cy: py(0), r: 4 }));
    const last = pts[pts.length - 1];
    const escaped = Math.abs(last[0]) > RANGE || Math.abs(last[1]) > RANGE;
    const shrink = limit && lo > 0 ? stepsToShrink(Hm, eta, 1e-3) : Infinity;
    const vals2 = [`${num(Hm[0][0])}  ${num(Hm[0][1])} / ${num(Hm[1][0])}  ${num(Hm[1][1])}`, `${num(lo)}, ${num(hi)}`, T.kinds[kind], lo > 0 ? num(hi / lo) : '—',
      limit ? num(limit) : '—', Number.isFinite(shrink) ? String(shrink) : T.never];
    cellValues.forEach((c, i) => { c.textContent = vals2[i]; });
    status.textContent = `${T.summary(T.kinds[kind], limit ? num(limit) : null, limit && lo > 0 ? num(bestStep(lo, hi)) : null)} ${T.pathNote(pts.length - 1, escaped)} ${T.startNote}`;
  }

  render();
}
