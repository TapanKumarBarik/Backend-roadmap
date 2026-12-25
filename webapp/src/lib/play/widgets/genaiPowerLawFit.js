import { h, s } from '../dom.js';
import { PLAY_GENAI_J } from '../../../config/play-genai-j.js';
import { CONSTRUCTED, MIN_RUNS, NOISE_MAX, REAL_RUNS, analyse } from '../traces/genaiPowerLaw.js';

export const SHEET = 'genaij';
const T = PLAY_GENAI_J.powerlaw;
const W = 320;
const H = 220;
const M = { left: 40, right: 14, top: 24, bottom: 38 };
const minus = (text) => text.replace('-', '−');
const fx = (x, k) => minus(x.toFixed(k));
const err = (x) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(3)}`;
const big = (n) => n.toLocaleString('en-US');
const exp = (n) => n.toExponential(0).replace('e+', 'e');
const axisN = (n) => (n >= 1e12 ? `${n / 1e12}T` : n >= 1e9 ? `${n / 1e9}B` : n >= 1e6 ? `${n / 1e6}M` : n >= 1e3 ? `${n / 1e3}k` : String(n));

/** The runs the fit may use, the data set and the noise in; the plain fit and the fit with a floor, their predictions for the runs left out against the truth, and a picture out. */
export function mount(body) {
  const state = /** @type {{ data: 'real' | 'constructed', which: 'seed0' | 'seed1' | 'mean', noise: number, k: number }} */ ({ data: 'real', which: 'mean', noise: CONSTRUCTED.noise, k: 5 });
  const total = () => (state.data === 'real' ? REAL_RUNS.length : CONSTRUCTED.sizes.length);

  const dataButtons = Object.keys(T.datasets).map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.data = /** @type {'real' | 'constructed'} */ (key); state.k = key === 'constructed' ? CONSTRUCTED.sizes.length : 5; render(); } }, T.datasets[key]));
  const seedButtons = Object.keys(T.seeds).map((key) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.which = /** @type {'seed0' | 'seed1' | 'mean'} */ (key); render(); } }, T.seeds[key]));
  const slider = (label, min, max, step, onInput) => {
    const value = h('b', { class: 'gj__mono' });
    const input = h('input', { type: 'range', min, max, step, 'aria-label': label, onInput: () => { onInput(Number(input.value)); render(); } });
    return { value, input, node: h('label', { class: 'gj__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sRuns = slider(T.runs, MIN_RUNS, 7, 1, (v) => { state.k = v; });
  const sNoise = slider(T.noise, 0, NOISE_MAX * 1000, 5, (v) => { state.noise = v / 1000; });
  const seedField = h('div', { class: 'lec-field' }, h('span', {}, T.which), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.which }, ...seedButtons));

  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const chartBox = h('div', { class: 'gj__chartbox' });
  const factsBox = h('div', { class: 'gj__tablewrap' });
  const predBox = h('div', { class: 'gj__tablewrap' });
  const localTitle = h('h4', { class: 'gj__h' }, T.localTitle);
  const localText = h('p', { class: 'gj__hint gj__mono' });
  const localNote = h('p', { class: 'gj__hint' }, T.localNote);
  const localBox = h('div', {}, localTitle, localText, localNote);

  body.replaceChildren(
    h('p', { class: 'gj__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.data), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.data }, ...dataButtons)), seedField),
    h('div', { class: 'gj__sliders' }, sRuns.node, sNoise.node),
    status, chartBox,
    h('h4', { class: 'gj__h' }, T.factsTitle), factsBox,
    h('h4', { class: 'gj__h' }, T.predTitle), predBox, localBox,
    h('p', { class: 'gj__hint' }, T.limit));

  function render() {
    const out = analyse({ data: state.data, which: state.which, noise: state.noise, k: state.k });
    state.k = out.used;
    const real = state.data === 'real';
    dataButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(T.datasets)[i] === state.data)));
    seedButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(T.seeds)[i] === state.which)));
    seedField.hidden = !real;
    sNoise.node.hidden = real;
    sRuns.input.max = String(total());
    sRuns.input.value = String(out.used);
    sRuns.value.textContent = `${out.used} of ${total()}`;
    sRuns.input.setAttribute('aria-valuetext', `${out.used} of ${total()}`);
    sNoise.input.value = String(Math.round(state.noise * 1000));
    sNoise.value.textContent = state.noise.toFixed(3);
    sNoise.input.setAttribute('aria-valuetext', state.noise.toFixed(3));

    const far = out.targets.at(-1);
    status.textContent = T.line(out.used, total(), out.plain.b, out.floored.e, out.floored.b)
      + (out.used >= total() && real ? T.allLine : real ? T.heldLine(far.n, far.actual, far.plain, far.plainError, far.floored, far.flooredError) : T.farLine(far.n, far.actual, far.plain, far.plainError, far.floored, far.flooredError));
    chartBox.replaceChildren(chart(out, real), legend(real));
    factsBox.replaceChildren(h('table', { class: 'gj__table' },
      h('thead', {}, h('tr', {}, ...T.factsHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {},
        h('tr', {}, h('th', { scope: 'row' }, T.fitNames.plain), h('td', {}, '0'), h('td', {}, fx(out.plain.a, 3)), h('td', {}, fx(out.plain.b, 3))),
        h('tr', {}, h('th', { scope: 'row' }, T.fitNames.floor), h('td', {}, fx(out.floored.e, 2)), h('td', {}, fx(out.floored.a, 3)), h('td', {}, fx(out.floored.b, 3))))));
    const head = real ? T.predHead.real : T.predHead.constructed;
    predBox.replaceChildren(h('table', { class: 'gj__table' },
      h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...out.targets.map((t) => h('tr', { class: real && !t.fitted ? 'is-now' : '' },
        h('th', { scope: 'row' }, real ? big(t.n) : exp(t.n)), h('td', {}, fx(t.actual, 3)), h('td', {}, fx(t.plain, 3)), h('td', {}, err(t.plainError)), h('td', {}, fx(t.floored, 3)), h('td', {}, err(t.flooredError)),
        real ? h('td', { class: 'gj__left' }, t.fitted ? T.used.yes : T.used.no) : null)))));
    localBox.hidden = !real;
    localText.textContent = real ? T.localLine(out.local) : '';
  }
  render();
}

/** Loss against size on log axes: the runs (filled when fitted, ringed when held out), the true law (dotted), the plain fit (solid) and the fit with a floor (dashed). */
function chart(out, real) {
  const ns = [...out.points.map((p) => p.n), ...out.targets.map((t) => t.n)];
  const lx0 = Math.log10(Math.min(...ns)) - 0.1;
  const lx1 = Math.log10(Math.max(...ns)) + 0.1;
  const ys = [...out.points.map((p) => p.loss), ...out.targets.flatMap((t) => [t.actual, t.plain, t.floored])];
  const hi = Math.max(...out.points.map((p) => p.loss)) + 0.15;
  const lo = Math.max(0, Math.min(...ys) - 0.1);
  const x = (n) => M.left + ((Math.log10(n) - lx0) / (lx1 - lx0)) * (W - M.left - M.right);
  const y = (v) => M.top + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - M.top - M.bottom);
  const line = (fn) => Array.from({ length: 61 }, (_, i) => { const n = 10 ** (lx0 + ((lx1 - lx0) * i) / 60); return `${x(n).toFixed(1)},${y(fn(n)).toFixed(1)}`; }).join(' ');
  const decades = [];
  for (let e = Math.ceil(lx0); e <= lx1; e += real ? 1 : 2) decades.push(10 ** e);
  const yTicks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  return s('svg', { class: 'gj__chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${T.chartLabel}. ${T.legend.fitted}, ${T.legend.held}, ${T.legend.plain}, ${T.legend.floor}${real ? '' : `, ${T.legend.truth}`}.` },
    ...yTicks.map((v) => s('g', {}, s('line', { class: 'gj__grid', x1: M.left, x2: W - M.right, y1: y(v), y2: y(v) }), s('text', { class: 'gj__tick', x: M.left - 5, y: y(v) + 4, 'text-anchor': 'end' }, v.toFixed(1)))),
    ...decades.map((n) => s('text', { class: 'gj__tick', x: x(n), y: H - M.bottom + 15, 'text-anchor': 'middle' }, axisN(n))),
    s('line', { class: 'gj__axis', x1: M.left, x2: W - M.right, y1: H - M.bottom, y2: H - M.bottom }),
    s('line', { class: 'gj__axis', x1: M.left, x2: M.left, y1: M.top, y2: H - M.bottom }),
    s('text', { class: 'gj__tick', x: M.left - 30, y: 13 }, T.yAxis),
    s('text', { class: 'gj__tick', x: (M.left + W - M.right) / 2, y: H - 4, 'text-anchor': 'middle' }, T.xAxis),
    out.truthAt ? s('polyline', { class: 'gj__curve gj__curve--truth', points: line(out.truthAt) }) : null,
    s('polyline', { class: 'gj__curve gj__curve--floor', points: line(out.flooredAt) }),
    s('polyline', { class: 'gj__curve gj__curve--plain', points: line(out.plainAt) }),
    ...out.points.map((p, i) => s('circle', { class: i < out.used ? 'gj__dot' : 'gj__ring', cx: x(p.n), cy: y(p.loss), r: i < out.used ? 4 : 5 })));
}

function legend(real) {
  const item = (mark, text) => h('li', {}, h('i', { class: `gj__mark gj__mark--${mark}`, 'aria-hidden': 'true' }), ' ', text);
  return h('ul', { class: 'gj__legend' }, item('dot', T.legend.fitted), item('ring', T.legend.held), item('plain', T.legend.plain), item('floor', T.legend.floor), real ? null : item('truth', T.legend.truth));
}
