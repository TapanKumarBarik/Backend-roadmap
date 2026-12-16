import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { BMI, PROGRESS } from '../ml/diabetesData.js';
import { DEGREE_MAX, N, N_MAX, N_MIN, X_RANGE, evaluate, polyAt } from '../ml/biasVariance.js';

export const SHEET = 'ml';
const T = PLAY_ML.biasvar;

const W = 520;
const H = 260;
const X0 = 46;
const X1 = 510;
const Y0 = 222;
const Y1 = 12;
const YMAX = 350;
const px = (b) => X0 + ((b - X_RANGE[0]) / (X_RANGE[1] - X_RANGE[0])) * (X1 - X0);
const py = (v) => Y0 - (v / YMAX) * (Y0 - Y1);
const f1 = (x) => (x >= 1000 ? Math.round(x).toLocaleString('en-US') : x.toFixed(1));
let uid = 0;

/** Fit a polynomial to a random sample of the 442 diabetes patients and see the fit, its error on the other patients, and how much it moves from sample to sample. */
export function mount(body) {
  const state = { degree: 1, n: 20, seed: 1 };
  const clip = `mlbv-clip-${uid++}`;

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const slider = (name, min, max, key) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step: 1, value: state[key], 'aria-label': name, onInput: () => { state[key] = +input.value; render(); } });
    return { value, input, node: h('label', {}, h('span', {}, name, ' ', value), input) };
  };
  const degree = slider(T.degree, 0, DEGREE_MAX, 'degree');
  const size = slider(T.n, N_MIN, N_MAX, 'n');
  const again = button(T.again, () => { state.seed += 20; render(); });
  const control = h('div', { class: 'mlgd__eta mlbv__control' }, degree.node, size.node, again);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlbv__svg', role: 'img', 'aria-label': T.label });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlbv__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(control, h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  const text = (x, y, t, anchor = 'middle') => s('text', { class: 'mlbv__label', x, y, 'text-anchor': anchor }, t);
  const curve = (coef) => {
    const pts = [];
    for (let b = X_RANGE[0]; b <= X_RANGE[1] + 1e-9; b += 0.5) pts.push(`${pts.length ? 'L' : 'M'}${px(b).toFixed(1)} ${py(Math.max(-400, Math.min(750, polyAt(coef, b)))).toFixed(1)}`);
    return pts.join('');
  };

  function render() {
    degree.value.textContent = String(state.degree);
    degree.input.setAttribute('aria-valuetext', T.degreeText(state.degree));
    size.value.textContent = String(state.n);
    size.input.setAttribute('aria-valuetext', `${state.n} patients`);
    const r = evaluate(state.degree, state.n, state.seed);
    const sample = new Set(r.fits[0].idx);

    svg.replaceChildren(s('defs', {}, s('clipPath', { id: clip }, s('rect', { x: X0, y: Y1, width: X1 - X0, height: Y0 - Y1 }))));
    svg.append(s('line', { class: 'mlbv__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }), s('line', { class: 'mlbv__axis', x1: X0, x2: X0, y1: Y0, y2: Y1 }));
    for (const v of [100, 200, 300]) svg.append(s('line', { class: 'mlbv__grid', x1: X0, x2: X1, y1: py(v), y2: py(v) }), text(X0 - 6, py(v) + 4, String(v), 'end'));
    for (const b of [20, 25, 30, 35, 40]) svg.append(text(px(b), Y0 + 16, String(b)));
    svg.append(text((X0 + X1) / 2, H - 4, T.xAxis));
    const layer = s('g', { 'clip-path': `url(#${clip})` });
    for (let i = 0; i < N; i++) if (!sample.has(i)) layer.append(s('circle', { class: 'mlbv__rest', cx: px(BMI[i]), cy: py(PROGRESS[i]), r: 2 }));
    for (const f of r.fits.slice(1)) layer.append(s('path', { class: 'mlbv__other', d: curve(f.coef) }));
    for (const i of sample) layer.append(s('circle', { class: 'mlbv__sample', cx: px(BMI[i]), cy: py(PROGRESS[i]), r: 3.4 }));
    layer.append(s('path', { class: 'mlbv__fit', d: curve(r.fits[0].coef) }));
    svg.append(layer, text(X0 + 4, Y1 + 12, T.yAxis, 'start'));

    const vals = [f1(r.train), f1(r.test), f1(r.averageTest), f1(r.spread)];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    status.textContent = T.summary(state.degree, state.n, f1(r.train), f1(r.test));
  }

  render();
}
