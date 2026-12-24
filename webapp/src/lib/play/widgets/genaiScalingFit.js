import { h, s } from '../dom.js';
import { PLAY_GENAI_H } from '../../../config/play-genai-h.js';
import { DEFAULTS, FITS, LIMITS, TRUE, analyse, clampRange, fitLoss, trueLoss, truth } from '../traces/genaiScalingFit.js';

export const SHEET = 'genaih';
const T = PLAY_GENAI_H.scaling;
const W = 320;
const H = 220;
const M = { left: 40, right: 14, top: 12, bottom: 38 };
const fx = (x, k) => x.toFixed(k);
const exp10 = (e) => (e === 0 ? '1' : `1e${String(e).replace('-', '−')}`);

/** Noise and the range of the small runs in; the power law fitted to them, its prediction of the big run against the true loss, and a picture of both out. */
export function mount(body) {
  const state = { noise: DEFAULTS.noise, low: DEFAULTS.low, high: DEFAULTS.high, draw: 'all' };

  const slider = (label, min, max, step, key, show, onChange) => {
    const value = h('b', { class: 'gh__mono' });
    const input = h('input', { type: 'range', min, max, step, 'aria-label': label, onInput: () => { onChange(Number(input.value)); render(); } });
    return { key, value, input, show, node: h('label', { class: 'gh__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sNoise = slider(T.noise, 0, LIMITS.noiseMax * 1000, 1, 'noise', (v) => `${(v / 10).toFixed(1)}%`, (v) => { state.noise = v / 1000; });
  const sLow = slider(T.low, LIMITS.lowMin, LIMITS.lowMax, 1, 'low', (v) => String(v).replace('-', '−'), (v) => { Object.assign(state, clampRange(v, state.high)); });
  const sHigh = slider(T.high, LIMITS.highMin, LIMITS.highMax, 1, 'high', (v) => String(v).replace('-', '−'), (v) => { Object.assign(state, clampRange(state.low, v)); });

  const drawButtons = FITS.map((spec) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.draw = spec.key; render(); } }, T.fitNames[spec.key]));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const chartBox = h('div', { class: 'gh__chartbox' });
  const floorLine = h('p', { class: 'gh__hint' });
  const tableBox = h('div', { class: 'gh__tablewrap' });
  const runsBox = h('div', { class: 'gh__tablewrap' });

  body.replaceChildren(
    h('p', { class: 'gh__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gh__sliders' }, sNoise.node, sLow.node, sHigh.node),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.draw), h('div', { class: 'gh__row', role: 'group', 'aria-label': T.draw }, ...drawButtons))),
    status, chartBox, floorLine,
    h('h4', { class: 'gh__h' }, T.fitsTitle), tableBox,
    h('details', { class: 'gh__details' }, h('summary', {}, T.runsTitle), runsBox),
    h('p', { class: 'gh__hint' }, T.limit));

  function render() {
    const settings = { noise: state.noise, low: state.low, high: state.high };
    const out = analyse(settings);
    for (const sl of [sNoise, sLow, sHigh]) {
      const raw = sl.key === 'noise' ? Math.round(state.noise * 1000) : state[sl.key];
      sl.input.value = String(raw);
      sl.value.textContent = sl.show(raw);
      sl.input.setAttribute('aria-valuetext', sl.show(raw));
    }
    drawButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(FITS[i].key === state.draw)));
    const chosen = out.fits.find((f) => f.key === state.draw);
    status.textContent = T.line(T.fitNames[chosen.key], fx(chosen.prediction, 4), fx(truth, 4), T.errorText(chosen.errorPct));
    floorLine.textContent = chosen.floor > 0 ? T.floorLine(fx(chosen.floor, 3), fx(TRUE.c, 3)) : '';
    floorLine.hidden = chosen.floor === 0;
    chartBox.replaceChildren(chart(out, chosen, state.low), legend());

    tableBox.replaceChildren(h('table', { class: 'gh__table' },
      h('thead', {}, h('tr', {}, ...T.fitsHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...out.fits.map((f) => h('tr', { class: f.key === state.draw ? 'is-now' : '' },
        h('th', { scope: 'row' }, T.fitNames[f.key]),
        h('td', {}, String(f.runs)),
        h('td', {}, fx(f.floor, 3)), h('td', {}, fx(f.a, 3)), h('td', {}, fx(f.b, 3)),
        h('td', {}, fx(f.prediction, 4)),
        h('td', {}, `${f.errorPct < 0 ? '−' : ''}${fx(Math.abs(f.errorPct), 2)}%`))))));
    runsBox.replaceChildren(h('table', { class: 'gh__table' },
      h('thead', {}, h('tr', {}, ...T.runsHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...out.runs.map((r) => h('tr', {}, h('th', { scope: 'row' }, `C = ${exp10(r.exponent)}`), h('td', {}, fx(r.loss, 4)))))));
  }
  render();
}

/** The picture: the runs, the true law (dashed), the chosen fit, the true loss of the big run (ring) and the predicted one (diamond). Compute is on a log axis, loss on a plain one. */
function chart(out, chosen, low) {
  const losses = [...out.runs.map((r) => r.loss), truth, chosen.prediction];
  const lo = Math.min(...losses) - 0.06;
  const hi = Math.max(...losses) + 0.06;
  const x = (e) => M.left + ((e - low) / (0 - low)) * (W - M.left - M.right);
  const y = (v) => M.top + (1 - (v - lo) / (hi - lo)) * (H - M.top - M.bottom);
  const line = (fn) => {
    const pts = [];
    for (let i = 0; i <= 60; i += 1) { const e = low + ((0 - low) * i) / 60; pts.push(`${x(e).toFixed(1)},${y(Math.min(hi, Math.max(lo, fn(10 ** e)))).toFixed(1)}`); }
    return pts.join(' ');
  };
  const ticks = [];
  for (let e = Math.ceil(low / 2) * 2; e <= 0; e += 2) ticks.push(e);
  const yTicks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  const bx = x(0);
  return s('svg', { class: 'gh__chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${T.chartLabel}. ${T.legend.runs}, ${T.legend.truth}, ${T.legend.fit}.` },
    ...yTicks.map((v) => s('g', {}, s('line', { class: 'gh__grid', x1: M.left, x2: W - M.right, y1: y(v), y2: y(v) }), s('text', { class: 'gh__tick', x: M.left - 5, y: y(v) + 4, 'text-anchor': 'end' }, v.toFixed(2)))),
    ...ticks.map((e) => s('text', { class: 'gh__tick', x: x(e), y: H - M.bottom + 15, 'text-anchor': 'middle' }, exp10(e))),
    s('line', { class: 'gh__axis', x1: M.left, x2: W - M.right, y1: H - M.bottom, y2: H - M.bottom }),
    s('line', { class: 'gh__axis', x1: M.left, x2: M.left, y1: M.top, y2: H - M.bottom }),
    s('text', { class: 'gh__tick', x: M.left + 6, y: M.top + 10 }, T.yAxis),
    s('text', { class: 'gh__tick', x: (M.left + W - M.right) / 2, y: H - 4, 'text-anchor': 'middle' }, T.xAxis),
    s('polyline', { class: 'gh__curve gh__curve--truth', points: line(trueLoss) }),
    s('polyline', { class: 'gh__curve gh__curve--fit', points: line((c) => fitLoss(chosen, c)) }),
    ...out.runs.map((r) => s('circle', { class: 'gh__dot', cx: x(r.exponent), cy: y(r.loss), r: 4 })),
    s('circle', { class: 'gh__ring', cx: bx, cy: y(truth), r: 6 }),
    s('polygon', { class: 'gh__diamond', points: `${bx},${y(chosen.prediction) - 6} ${bx + 6},${y(chosen.prediction)} ${bx},${y(chosen.prediction) + 6} ${bx - 6},${y(chosen.prediction)}` }));
}

/** The key to the picture, with the same marks as the picture. */
function legend() {
  const item = (mark, text) => h('li', {}, h('i', { class: `gh__mark gh__mark--${mark}`, 'aria-hidden': 'true' }), ' ', text);
  return h('ul', { class: 'gh__legend' }, item('dot', T.legend.runs), item('truth', T.legend.truth), item('fit', T.legend.fit), item('ring', T.legend.big), item('diamond', T.legend.predicted));
}
