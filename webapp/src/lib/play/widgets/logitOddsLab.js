import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { FLIGHTS, N, T_MIN, correct, gradientStep, loss, mle, newtonStep, oddsRatioColder, prob } from '../ml/logitFit.js';

export const SHEET = 'ml';
const T = PLAY_ML.logitodds;

const W = 520;
const H = 280;
const PAD = { l: 44, r: 12, t: 14, b: 38 };
const X_LO = 25;
const X_HI = 85;
const px = (t) => PAD.l + ((t - X_LO) / (X_HI - X_LO)) * (W - PAD.l - PAD.r);
const py = (p) => H - PAD.b - p * (H - PAD.t - PAD.b);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 3 significant digits, large and small numbers as m×10ⁿ. */
function fmt(x) {
  if (!Number.isFinite(x)) return '∞';
  const a = Math.abs(x);
  if (a >= 1e4 || (a < 1e-3 && a > 0)) {
    const [m, e] = x.toExponential(2).split('e');
    const sup = [...String(parseInt(e, 10))].map((c) => ({ '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }[c])).join('');
    return `${m.replace('-', '−')}×10${sup}`;
  }
  return String(Number(x.toPrecision(3))).replace('-', '−');
}

/** Logistic regression on the 23 shuttle flights: set the two weights yourself, or step towards the best fit, and see the log-loss, the odds ratio and the probability at any temperature. */
export function mount(body) {
  const best = mle();
  const state = { b: 0, w: 0, t: 60, steps: 0 };

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mllo__svg', role: 'img', 'aria-label': T.label });
  const slider = (name, min, max, key) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step: 0.01, value: state[key], 'aria-label': name, onInput: () => { state[key] = +input.value; state.steps = 0; render(); } });
    return { value, input, node: h('label', {}, h('span', {}, name, ' ', value), input) };
  };
  const bSlider = slider(T.b, -4, 3, 'b');
  const wSlider = slider(T.w, -5, 1, 'w');
  const tValue = h('b');
  const tInput = h('input', { type: 'range', min: X_LO, max: X_HI, step: 1, value: state.t, 'aria-label': T.at, onInput: () => { state.t = +tInput.value; render(); } });
  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const buttons = [
    button(T.newton, () => { Object.assign(state, newtonStep(state.b, state.w)); state.b = clamp(state.b, -4, 3); state.w = clamp(state.w, -5, 1); state.steps += 1; render(); }),
    button(T.gradient, () => { Object.assign(state, gradientStep(state.b, state.w, best.safeStep)); state.b = clamp(state.b, -4, 3); state.w = clamp(state.w, -5, 1); state.steps += 1; render(); }),
    button(T.jump, () => { state.b = best.b; state.w = best.w; render(); }),
    button(T.reset, () => { state.b = 0; state.w = 0; state.steps = 0; render(); })
  ];
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(
    h('div', { class: 'mlgd__eta mllo__control' }, bSlider.node, wSlider.node),
    h('div', { class: 'lec-controls' }, ...buttons),
    h('div', { class: 'mlfit__stage' }, svg),
    h('div', { class: 'mlgd__eta mllo__control' }, h('label', {}, h('span', {}, T.at, ' ', tValue), tInput)),
    h('p', { class: 'mlgd__hint' }, T.legend),
    h('div', { class: 'mlfit__grid4 mllo__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value))),
    status);

  const text = (x, y, t, anchor = 'middle') => s('text', { class: 'mllo__label', x, y, 'text-anchor': anchor }, t);
  const curvePath = (b, w) => {
    const pts = [];
    for (let t = X_LO; t <= X_HI; t += 1) pts.push(`${pts.length ? 'L' : 'M'}${px(t).toFixed(1)} ${py(prob(b, w, t)).toFixed(1)}`);
    return pts.join('');
  };

  function render() {
    bSlider.value.textContent = fmt(state.b);
    wSlider.value.textContent = fmt(state.w);
    bSlider.input.value = String(state.b);
    wSlider.input.value = String(state.w);
    bSlider.input.setAttribute('aria-valuetext', `${fmt(state.b)} log-odds at 70 F`);
    wSlider.input.setAttribute('aria-valuetext', `${fmt(state.w)} log-odds per 10 F`);
    tValue.textContent = `${state.t} °F`;
    tInput.setAttribute('aria-valuetext', `${state.t} degrees Fahrenheit`);

    svg.replaceChildren(s('rect', { class: 'mllo__outside', x: px(X_LO), y: PAD.t, width: px(T_MIN) - px(X_LO), height: H - PAD.t - PAD.b }));
    for (const p of [0, 0.25, 0.5, 0.75, 1]) svg.append(s('line', { class: 'mllo__gline', x1: PAD.l, x2: W - PAD.r, y1: py(p), y2: py(p) }), text(PAD.l - 6, py(p) + 4, String(p), 'end'));
    for (const t of [30, 40, 50, 60, 70, 80]) svg.append(text(px(t), H - 20, String(t)));
    svg.append(text((PAD.l + W - PAD.r) / 2, H - 4, T.xAxis));
    const seen = new Map();
    FLIGHTS.forEach(([t, rings]) => {
      const key = `${t}-${rings > 0}`;
      const k = seen.get(key) || 0;
      seen.set(key, k + 1);
      const y = rings > 0 ? py(1) + (k + 0.6) * 9 : py(0) - (k + 0.6) * 9;
      svg.append(s('circle', { class: rings > 0 ? 'mllo__yes' : 'mllo__no', cx: px(t), cy: y, r: 3.6 }));
    });
    svg.append(s('path', { class: 'mllo__best', d: curvePath(best.b, best.w) }), s('path', { class: 'mllo__fit', d: curvePath(state.b, state.w) }));
    const pAt = prob(state.b, state.w, state.t);
    svg.append(s('line', { class: 'mllo__probe', x1: px(state.t), x2: px(state.t), y1: PAD.t, y2: H - PAD.b }), s('circle', { class: 'mllo__dot', cx: px(state.t), cy: py(pAt), r: 5.5 }));

    const now = loss(state.b, state.w);
    const odds = Math.exp(state.b + state.w * ((state.t - 70) / 10));
    const orr = oddsRatioColder(state.w);
    const orBest = oddsRatioColder(best.w, best.seW);
    const vals = [fmt(now), fmt(best.loss), fmt(orr.value), `${fmt(orBest.value)} (${fmt(orBest.low)} to ${fmt(orBest.high)})`, `${fmt(pAt)}`, fmt(odds), `${correct(state.b, state.w)} of ${N}`];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });

    const excess = now - best.loss;
    if (state.t < T_MIN) status.textContent = T.outside(state.t, T_MIN, fmt(pAt));
    else if (excess < 1e-3) status.textContent = T.atBest(state.steps);
    else if (state.steps > 0) status.textContent = T.moving(state.steps, fmt(excess));
    else status.textContent = T.away(fmt(excess));
  }

  render();
}
