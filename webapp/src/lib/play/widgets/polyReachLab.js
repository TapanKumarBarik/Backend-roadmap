import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { HP, MPG } from '../ml/autoMpgData.js';
import { BASES, DEGREE_MAX, HP_MAX, evaluate, predict } from '../ml/polyReach.js';

export const SHEET = 'ml';
const T = PLAY_ML.polyreach;

const W = 520;
const H = 300;
const PAD = { l: 44, r: 12, t: 12, b: 36 };
const X_LO = 40;
const X_HI = 262;
const Y_LO = -10;
const Y_HI = 60;
const px = (v) => PAD.l + ((v - X_LO) / (X_HI - X_LO)) * (W - PAD.l - PAD.r);
const py = (v) => H - PAD.b - ((v - Y_LO) / (Y_HI - Y_LO)) * (H - PAD.t - PAD.b);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
let uid = 0;

/** 3 significant digits, big numbers as m×10ⁿ. */
function fmt(x) {
  if (x === null || x === undefined) return '—';
  if (!Number.isFinite(x)) return '∞';
  const a = Math.abs(x);
  if (a >= 1e5 || (a < 1e-2 && a > 0)) {
    const [m, e] = x.toExponential(2).split('e');
    const sup = [...String(parseInt(e, 10))].map((c) => ({ '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }[c])).join('');
    return `${m.replace('-', '−')}×10${sup}`;
  }
  return String(Number(x.toPrecision(3))).replace('-', '−');
}

/** Fit a polynomial of the degree you choose to the cars with at most so much horsepower, and see what it says about the faster ones. */
export function mount(body) {
  const state = { degree: 2, basis: 'scaled', cut: 120 };
  const clip = `mlpr-clip-${uid++}`;

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlpr__svg', role: 'img', 'aria-label': T.label });
  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const slider = (name, min, max, step, key) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: state[key], 'aria-label': name, onInput: () => { state[key] = +input.value; render(); } });
    return { value, input, node: h('label', {}, h('span', {}, name, ' ', value), input) };
  };
  const degree = slider(T.degree, 1, DEGREE_MAX, 1, 'degree');
  const cut = slider(T.cut, 80, HP_MAX, 5, 'cut');
  const basisButtons = BASES.map((b) => button(T.bases[b], () => { state.basis = b; render(); }));
  const basisSeg = h('div', { class: 'lec-field' }, h('span', {}, T.basis), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.basis }, ...basisButtons));
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(
    h('div', { class: 'mlgd__eta mlpr__control' }, degree.node, cut.node),
    h('div', { class: 'lec-controls' }, basisSeg),
    h('div', { class: 'mlfit__stage' }, svg),
    h('p', { class: 'mlgd__hint' }, T.legend),
    h('div', { class: 'mlfit__grid4 mlpr__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value))),
    status);

  const text = (x, y, t, anchor = 'middle', cls = 'mlpr__label') => s('text', { class: cls, x, y, 'text-anchor': anchor }, t);

  function render() {
    degree.value.textContent = String(state.degree);
    degree.input.setAttribute('aria-valuetext', T.degreeText(state.degree));
    cut.value.textContent = state.cut >= HP_MAX ? T.allCars : `${state.cut} hp`;
    cut.input.setAttribute('aria-valuetext', state.cut >= HP_MAX ? T.allCars : `${state.cut} horsepower`);
    basisButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(BASES[i] === state.basis)));

    const r = evaluate(state.degree, state.basis, state.cut);
    svg.replaceChildren(s('defs', {}, s('clipPath', { id: clip }, s('rect', { x: PAD.l, y: PAD.t, width: W - PAD.l - PAD.r, height: H - PAD.t - PAD.b }))));
    if (state.cut < HP_MAX) svg.append(s('rect', { class: 'mlpr__beyond', x: px(state.cut), y: PAD.t, width: px(X_HI) - px(state.cut), height: H - PAD.t - PAD.b }));
    for (const v of [0, 20, 40, 60]) svg.append(s('line', { class: 'mlpr__gline', x1: PAD.l, x2: W - PAD.r, y1: py(v), y2: py(v) }), text(PAD.l - 6, py(v) + 4, String(v), 'end'));
    for (const v of [50, 100, 150, 200, 250]) svg.append(text(px(v), H - 18, String(v)));
    svg.append(s('line', { class: 'mlpr__axis', x1: PAD.l, x2: W - PAD.r, y1: py(Y_LO), y2: py(Y_LO) }), text((PAD.l + W - PAD.r) / 2, H - 3, T.xAxis));
    const layer = s('g', { 'clip-path': `url(#${clip})` });
    HP.forEach((hp, i) => layer.append(s('circle', { class: hp <= state.cut ? 'mlpr__train' : 'mlpr__held', cx: px(hp), cy: py(MPG[i]), r: hp <= state.cut ? 2.6 : 3.4 })));
    const pts = [];
    for (let v = X_LO; v <= X_HI; v += 1) pts.push(`${pts.length ? 'L' : 'M'}${px(v).toFixed(1)} ${py(clamp(predict(r.fit, v, state.degree, state.basis), -60, 120)).toFixed(1)}`);
    layer.append(s('path', { class: 'mlpr__fit', d: pts.join('') }));
    svg.append(layer, text(PAD.l + 4, PAD.t + 12, T.yAxis, 'start'));

    const ill = r.fit.cond > 1e12;
    const vals = [String(r.train), `${state.degree + 1} / ${r.fit.rank}`, fmt(r.fit.cond), fmt(r.trainError), fmt(r.heldError), fmt(r.at230)];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    if (ill || r.fit.rank < state.degree + 1) status.textContent = T.broken(fmt(r.fit.cond), r.fit.rank, state.degree + 1);
    else if (r.heldError !== null && r.heldError > 20) status.textContent = T.far(fmt(r.heldError), state.cut);
    else if (r.heldError === null) status.textContent = T.all(fmt(r.trainError));
    else status.textContent = T.fine(fmt(r.trainError), fmt(r.heldError), state.cut);
  }

  render();
}
