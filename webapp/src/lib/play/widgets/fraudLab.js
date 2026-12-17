import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { SAMPLE_RATE, bestThreshold, edge, equivalentWeight, outcome, prob } from '../ml/m3Fraud.js';
import { FRAUD, LEGIT } from '../ml/fraudScores.js';

export const SHEET = 'ml';
const T = PLAY_ML.m3fraud;

const W = 520;
const H = 190;
const X0 = 46;
const X1 = 508;
const TOP = 26;
const BASE = 150;
const T_LOW = -12;
const T_HIGH = 12;
const LOW_BIN = Math.round((T_LOW - edge(0)) / 0.5);
const HIGH_BIN = Math.round((T_HIGH - edge(0)) / 0.5);
const NF = FRAUD.reduce((a, b) => a + b, 0);
const NL = LEGIT.reduce((a, b) => a + b, 0);
const SHARE_MAX = Math.max(...FRAUD.slice(LOW_BIN, HIGH_BIN).map((v) => v / NF), ...LEGIT.slice(LOW_BIN, HIGH_BIN).map((v) => v / NL));
const px = (t) => X0 + ((t - T_LOW) / (T_HIGH - T_LOW)) * (X1 - X0);
const py = (share) => BASE - (share / SHARE_MAX) * (BASE - TOP);
const pct = (x) => `${(x * 100).toFixed(x < 0.01 ? 2 : 1)}%`;
const num = (x) => (x >= 100 ? Math.round(x).toLocaleString('en-US') : x.toFixed(1));

/** Real fraud scores in a rare-event setting: choose the fraud rate, the cost of a miss and the threshold, and read off who gets flagged per 100,000 transactions. */
export function mount(body) {
  const state = { rateLog: Math.log10(SAMPLE_RATE), ratioLog: 1.4, t: 0 };
  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const slider = (label, min, max, step, key, aria) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: state[key], 'aria-label': aria, onInput: () => { state[key] = +input.value; render(); } });
    return { key, value, input, node: h('div', { class: 'mlgd__eta' }, h('label', {}, h('span', {}, label, ' ', value), input)) };
  };
  const rate = slider(T.rate, -3.3, -0.7, 0.01, 'rateLog', T.rate);
  const ratio = slider(T.ratio, 0, 3, 0.01, 'ratioLog', T.ratio);
  const thr = slider(T.threshold, T_LOW, T_HIGH, 0.5, 't', T.threshold);
  const sliders = [rate, ratio, thr];
  const actual = button(T.actual, () => { state.rateLog = Math.log10(SAMPLE_RATE); render(); });
  const best = button(T.best, () => { state.t = bestThreshold(10 ** state.rateLog, 10 ** state.ratioLog).t; render(); });
  const half = button(T.half, () => { state.t = 0; render(); });
  const controls = h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.shortcuts), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.shortcuts }, actual, best, half)));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlfr__svg', role: 'img' });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlfr__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(...sliders.map((x) => x.node), controls, h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  const label = (x, y, text, anchor = 'start', cls = 'mlfr__label') => s('text', { class: cls, x, y, 'text-anchor': anchor }, text);

  function render() {
    const r = 10 ** state.rateLog;
    const k = 10 ** state.ratioLog;
    const o = outcome(state.t, r, k);
    const b = bestThreshold(r, k);
    const ob = outcome(b.t, r, k);
    rate.value.textContent = pct(r);
    ratio.value.textContent = `${k >= 10 ? Math.round(k) : k.toFixed(1)} : 1`;
    thr.value.textContent = T.thresholdText(prob(state.t).toFixed(prob(state.t) < 0.01 || prob(state.t) > 0.99 ? 5 : 3), state.t.toFixed(1));
    rate.input.value = state.rateLog;
    ratio.input.value = state.ratioLog;
    thr.input.value = state.t;
    thr.input.setAttribute('aria-valuetext', `probability ${prob(state.t).toFixed(5)}`);

    svg.setAttribute('aria-label', T.summarySvg(prob(state.t).toFixed(4), num(o.hit), num(o.alarm), num(o.miss)));
    svg.replaceChildren();
    svg.append(s('line', { class: 'mlfr__axis', x1: X0, x2: X1, y1: BASE, y2: BASE }));
    for (let t = T_LOW; t <= T_HIGH; t += 4) svg.append(label(px(t), BASE + 16, String(t), 'middle'), s('line', { class: 'mlfr__tick', x1: px(t), x2: px(t), y1: BASE, y2: BASE + 4 }));
    svg.append(label(X1, BASE + 33, T.xAxis, 'end'), label(X0, 14, T.title));
    const area = (counts, total, cls) => {
      const pts = [];
      for (let i = LOW_BIN; i < HIGH_BIN; i++) {
        const x0 = px(edge(i));
        const x1 = px(edge(i + 1));
        const y = py(counts[i] / total);
        pts.push(`${x0.toFixed(1)},${y.toFixed(1)}`, `${x1.toFixed(1)},${y.toFixed(1)}`);
      }
      svg.append(s('polygon', { class: cls, points: `${px(edge(LOW_BIN)).toFixed(1)},${BASE} ${pts.join(' ')} ${px(edge(HIGH_BIN)).toFixed(1)},${BASE}` }));
    };
    area(LEGIT, NL, 'mlfr__legit');
    area(FRAUD, NF, 'mlfr__fraud');
    svg.append(s('rect', { class: 'mlfr__flag', x: px(Math.max(state.t, T_LOW)), y: TOP - 6, width: Math.max(0, X1 - px(Math.max(state.t, T_LOW))), height: BASE - TOP + 6 }));
    svg.append(s('line', { class: 'mlfr__line', x1: px(state.t), x2: px(state.t), y1: TOP - 6, y2: BASE }), s('line', { class: 'mlfr__best', x1: px(b.t), x2: px(b.t), y1: TOP - 6, y2: BASE }));
    svg.append(s('rect', { class: 'mlfr__legit mlfr__key', x: X1 - 180, y: 8, width: 10, height: 10 }), label(X1 - 166, 17, T.legit), s('rect', { class: 'mlfr__fraud mlfr__key', x: X1 - 66, y: 8, width: 10, height: 10 }), label(X1 - 52, 17, T.fraud));

    const vals = [num(o.flagged), num(o.hit), num(o.alarm), num(o.miss), Number.isNaN(o.precision) ? '-' : pct(o.precision), pct(o.recall), num(o.cost), `${prob(b.t).toFixed(prob(b.t) < 0.01 ? 4 : 3)} (${num(ob.cost)})`, num(equivalentWeight(prob(state.t)))];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    status.textContent = T.status({ rate: pct(r), flagged: num(o.flagged), hit: num(o.hit), alarm: num(o.alarm), precision: Number.isNaN(o.precision) ? '-' : pct(o.precision), recall: pct(o.recall), p: prob(state.t).toFixed(4), bestP: prob(b.t).toFixed(4), here: o.cost <= ob.cost + 1e-9 });
  }

  render();
}
