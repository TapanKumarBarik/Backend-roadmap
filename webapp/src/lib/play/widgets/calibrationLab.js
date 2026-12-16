import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { CALIBRATION_DATA as D } from '../ml/calibrationData.js';
import { atThreshold, brier, calibrate, ece, logLoss, noiseFloor, reliability } from '../ml/calibration.js';

export const SHEET = 'ml';
const T = PLAY_ML.calibration;

const W = 520;
const H = 292;
const X0 = 46;
const X1 = 502;
const Y0 = 244;
const Y1 = 14;
const px = (v) => X0 + v * (X1 - X0);
const py = (v) => Y0 - v * (Y0 - Y1);
const f3 = (x) => x.toFixed(3);
const pct = (x) => (x == null ? '-' : `${(100 * x).toFixed(1)}%`);

/** The probabilities of four real models on 146 test patients: pick a repair, the size of the calibration set, the bins and a decision threshold, and see the reliability curve and the scores. */
export function mount(body) {
  const state = { model: 'bayes', method: 'none', size: 146, bins: 10, scheme: 'width', threshold: 0.5 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labelOf, key, after) => {
    const buttons = keys.map((k) => button(labelOf(k), () => { state[key] = k; if (after) after(); render(); }));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const segs = [
    seg(T.model, Object.keys(D.models), (k) => T.models[k], 'model'),
    seg(T.method, Object.keys(T.methods), (k) => T.methods[k], 'method'),
    seg(T.size, T.sizes, (k) => String(k), 'size'),
    seg(T.scheme, Object.keys(T.schemes), (k) => T.schemes[k], 'scheme')
  ];
  const range = (name, key, min, max, step, show) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: state[key], 'aria-label': name, onInput: () => { state[key] = +input.value; render(); } });
    return { value, input, show, key, node: h('label', {}, h('span', {}, name, ' ', value), input) };
  };
  const binsRange = range(T.bins, 'bins', 3, 20, 1, (v) => String(v));
  const thrRange = range(T.threshold, 'threshold', 0.05, 0.95, 0.05, (v) => v.toFixed(2));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlca__svg', role: 'img', 'aria-label': T.label });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlca__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const legend = h('p', { class: 'mlgd__hint' }, T.legend);
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, segs[0].node, segs[1].node),
    h('div', { class: 'lec-controls' }, segs[2].node, segs[3].node),
    h('div', { class: 'mlgd__eta mlca__ranges' }, binsRange.node, thrRange.node),
    h('div', { class: 'mlfit__stage' }, svg), legend, grid, status);

  const label = (x, y, text, anchor = 'middle') => s('text', { class: 'mlsp__label', x, y, 'text-anchor': anchor }, text);

  function curve(rows, cls) {
    const pts = rows.filter((r) => r.n);
    const line = s('polyline', { class: `mlca__line ${cls}`, points: pts.map((r) => `${px(r.mean).toFixed(1)},${py(r.share).toFixed(1)}`).join(' ') });
    const dots = pts.map((r) => s('circle', { class: `mlca__dot ${cls}`, cx: px(r.mean), cy: py(r.share), r: Math.min(11, 2.5 + Math.sqrt(r.n) * 0.95) }, s('title', {}, T.dotTitle(r.n, f3(r.mean), pct(r.share)))));
    return [line, ...dots];
  }

  function render() {
    for (const sg of segs) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(sg.keys[i] === state[sg.key])));
    for (const r of [binsRange, thrRange]) {
      r.value.textContent = r.show(state[r.key]);
      r.input.setAttribute('aria-valuetext', r.show(state[r.key]));
    }
    segs[2].node.style.display = state.method === 'none' ? 'none' : '';

    const m = D.models[state.model];
    const calScores = m.cal.slice(0, state.size);
    const calLabels = D.labelsCal.slice(0, state.size);
    const y = D.labelsTest;
    const fit = calibrate(state.method, calScores, calLabels, m.test);
    const p = fit.p;
    const rawRows = reliability(m.test, y, state.bins, state.scheme);
    const rows = reliability(p, y, state.bins, state.scheme);

    svg.replaceChildren();
    svg.append(s('line', { class: 'mlsp__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }), s('line', { class: 'mlsp__axis', x1: X0, x2: X0, y1: Y0, y2: Y1 }));
    for (const v of [0, 0.5, 1]) {
      svg.append(s('line', { class: 'mlsp__grid', x1: X0, x2: X1, y1: py(v), y2: py(v) }), label(X0 - 6, py(v) + 4, String(v), 'end'), label(px(v), Y0 + 18, String(v)));
    }
    svg.append(label((X0 + X1) / 2, Y0 + 36, T.xAxis), label(X0 + 4, Y1 + 8, T.yAxis, 'start'));
    svg.append(s('line', { class: 'mlca__diag', x1: px(0), y1: py(0), x2: px(1), y2: py(1) }));
    svg.append(s('line', { class: 'mlca__thr', x1: px(state.threshold), x2: px(state.threshold), y1: Y0, y2: Y1 + 14 }), label(px(state.threshold), Y1 + 10, T.thresholdMark(state.threshold.toFixed(2))));
    if (state.method !== 'none') svg.append(...curve(rawRows, 'mlca--raw'));
    svg.append(...curve(rows, 'mlca--now'));

    const rawEce = ece(m.test, y, state.bins, state.scheme);
    const e = ece(p, y, state.bins, state.scheme);
    const floor = noiseFloor(p, state.bins, state.scheme, 200, 1);
    const d = atThreshold(p, y, state.threshold);
    const vals = [f3(e), f3(brier(p, y)), f3(logLoss(p, y)), f3(floor), pct(d.accuracy), pct(d.precision), pct(d.recall)];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    svg.setAttribute('aria-label', T.summary(T.models[state.model], T.methods[state.method], f3(e), state.bins));
    status.textContent = T.status({
      model: T.models[state.model], method: state.method, size: state.size, bins: state.bins,
      raw: f3(rawEce), now: f3(e), floor: f3(floor), inside: e <= floor * 1.2,
      a: fit.a == null ? null : f3(fit.a), b: fit.b == null ? null : f3(fit.b), steps: fit.steps ? fit.steps.length : null,
      called: d.called, threshold: state.threshold.toFixed(2)
    });
  }

  render();
}
