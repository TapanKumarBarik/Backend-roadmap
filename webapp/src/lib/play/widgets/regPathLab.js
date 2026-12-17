import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { GRID, NAMES, RHOS, curve, evaluate } from '../ml/regPath.js';

export const SHEET = 'ml';
const T = PLAY_ML.regpath;

const W = 520;
const BAR_H = 20;
const BARS_H = NAMES.length * BAR_H + 16;
const CV_H = 170;
const X0 = 62;
const X1 = 500;
const SCALE = 45; // the bars run to plus and minus this many progression points
const fmt = (v, d = 1) => (Math.abs(v) < 0.05 && d === 1 ? '0' : v.toFixed(d).replace('-', '−'));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Ridge, lasso and elastic net on the 442 diabetes patients: the weight of each measurement at one penalty, and the cross-validated error along the whole path. */
export function mount(body) {
  const state = { index: 30, mix: 'lasso' };
  const cache = {};
  const curveOf = (mix) => (cache[mix] ||= curve(RHOS[mix]));
  const ols = evaluate(1e-7, 0).w; // the least-squares weights, drawn as a tick on every bar

  const bars = s('svg', { viewBox: `0 0 ${W} ${BARS_H}`, class: 'mlfit__svg mlrp__svg', role: 'img', 'aria-label': T.labelBars });
  const cvSvg = s('svg', { viewBox: `0 0 ${W} ${CV_H}`, class: 'mlfit__svg mlrp__svg', role: 'img', 'aria-label': T.labelCurve });
  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const mixButtons = Object.keys(RHOS).map((k) => button(T.mixes[k], () => { state.mix = k; render(); }));
  const mixSeg = h('div', { class: 'lec-field' }, h('span', {}, T.mix), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.mix }, ...mixButtons));
  const value = h('b');
  const input = h('input', { type: 'range', min: 0, max: GRID.length - 1, step: 1, value: state.index, 'aria-label': T.lambda, onInput: () => { state.index = +input.value; render(); } });
  const jumps = [
    button(T.least, () => { state.index = 0; render(); }),
    button(T.best, () => { state.index = curveOf(state.mix).best; render(); }),
    button(T.simplest, () => { state.index = curveOf(state.mix).simplest; render(); })
  ];
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, mixSeg),
    h('div', { class: 'mlgd__eta mlrp__control' }, h('label', {}, h('span', {}, T.lambda, ' ', value), input), ...jumps),
    h('div', { class: 'mlfit__stage' }, bars),
    h('p', { class: 'mlgd__hint' }, T.legend),
    h('div', { class: 'mlfit__stage' }, cvSvg),
    h('div', { class: 'mlfit__grid4 mlrp__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value))),
    status);

  const px = (v) => X0 + ((clamp(v, -SCALE, SCALE) + SCALE) / (2 * SCALE)) * (X1 - X0);
  const cx = (i) => X0 + (i / (GRID.length - 1)) * (X1 - X0);
  const cy = (rmse) => 12 + (1 - (clamp(rmse, 50, 80) - 50) / 30) * (CV_H - 46);
  const text = (x, y, t, anchor = 'start', cls = 'mlrp__label') => s('text', { class: cls, x, y, 'text-anchor': anchor }, t);

  function render() {
    const lambda = GRID[state.index];
    const rho = RHOS[state.mix];
    const r = evaluate(lambda, rho);
    const c = curveOf(state.mix);
    value.textContent = lambda < 0.01 ? lambda.toFixed(4) : lambda < 1 ? lambda.toFixed(3) : lambda.toFixed(2);
    input.value = String(state.index);
    input.setAttribute('aria-valuetext', `lambda ${value.textContent}`);
    mixButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(RHOS)[i] === state.mix)));

    bars.replaceChildren(s('line', { class: 'mlrp__zero', x1: px(0), x2: px(0), y1: 2, y2: BARS_H - 12 }));
    NAMES.forEach((nm, i) => {
      const y = 6 + i * BAR_H;
      const v = r.w[i];
      bars.append(text(X0 - 8, y + 13, nm, 'end'));
      if (Math.abs(v) > 1e-9) bars.append(s('rect', { class: v >= 0 ? 'mlrp__pos' : 'mlrp__neg', x: Math.min(px(0), px(v)), y: y + 2, width: Math.max(1, Math.abs(px(v) - px(0))), height: BAR_H - 6 }));
      else bars.append(text(px(0) + 6, y + 13, T.zero, 'start', 'mlrp__zerolabel'));
      bars.append(s('line', { class: 'mlrp__ols', x1: px(ols[i]), x2: px(ols[i]), y1: y + 1, y2: y + BAR_H - 3 }));
      bars.append(text(X1 + 14, y + 13, fmt(v), 'end'));
    });
    bars.append(text(px(-SCALE), BARS_H - 1, `−${SCALE}`, 'middle'), text(px(0), BARS_H - 1, '0', 'middle'), text(px(SCALE), BARS_H - 1, `+${SCALE}`, 'middle'));

    cvSvg.replaceChildren();
    for (const v of [50, 60, 70, 80]) cvSvg.append(s('line', { class: 'mlrp__gline', x1: X0, x2: X1, y1: cy(v), y2: cy(v) }), text(X0 - 8, cy(v) + 4, String(v), 'end'));
    for (let p = -3; p <= 2; p++) cvSvg.append(text(cx((p + 3) * 10), CV_H - 22, p === 0 ? '1' : `10${p < 0 ? '⁻' : ''}${['⁰', '¹', '²', '³'][Math.abs(p)]}`, 'middle'));
    cvSvg.append(text((X0 + X1) / 2, CV_H - 4, T.xAxis, 'middle'), text(X0 + 4, 10, T.yAxis));
    const d = c.points.map((p, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)} ${cy(p.rmse).toFixed(1)}`).join('');
    cvSvg.append(s('path', { class: 'mlrp__curve', d }));
    for (const [i, cls] of [[c.best, 'mlrp__mark'], [c.simplest, 'mlrp__mark mlrp__mark--se']]) cvSvg.append(s('line', { class: cls, x1: cx(i), x2: cx(i), y1: 12, y2: CV_H - 34 }));
    cvSvg.append(s('circle', { class: 'mlrp__dot', cx: cx(state.index), cy: cy(r.cv.rmse), r: 5.5 }));

    const vals = [r.nonzero + ' of ' + NAMES.length, fmt(r.dof, 2), fmt(r.l1, 1), fmt(r.trainRmse, 2), fmt(r.cv.rmse, 2), fmt(c.points[c.best].rmse, 2)];
    cells.forEach((cell, i) => { cell.value.textContent = vals[i]; });
    const zeros = NAMES.filter((_, i) => Math.abs(r.w[i]) <= 1e-9);
    if (r.nonzero === 0) status.textContent = T.none;
    else if (zeros.length) status.textContent = T.dropped(zeros.join(', '), r.nonzero);
    else if (state.index <= 2) status.textContent = T.small;
    else status.textContent = T.shrunk(fmt(r.l1, 1));
  }

  render();
}
