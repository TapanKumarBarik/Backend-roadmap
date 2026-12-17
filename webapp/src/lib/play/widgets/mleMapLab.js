import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { PRESETS, curves, map, mle, postMean } from '../ml/mleMap.js';

export const SHEET = 'ml';
const T = PLAY_ML.mlemap;

const W = 520;
const H = 250;
const X0 = 40;
const X1 = 506;
const Y0 = 206;
const Y1 = 40;
const px = (p) => X0 + p * (X1 - X0);
const py = (v) => Y0 - v * (Y0 - Y1);
const f3 = (x) => (x === null ? '-' : x.toFixed(3));

/** Set k successes in n trials and a Beta prior (its mean and how many imaginary trials it is worth), and watch the posterior peak (MAP) move away from the likelihood peak (MLE). */
export function mount(body) {
  const state = { preset: 'cold', n: 4, k: 4, strength: 2, mean: 0.5 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const keys = [...Object.keys(PRESETS), 'own'];
  const presetButtons = keys.map((key) => button(T.presets[key], () => {
    state.preset = key;
    if (key !== 'own') { state.n = PRESETS[key].n; state.k = PRESETS[key].k; }
    render();
  }));
  const presetNode = h('div', { class: 'lec-field' }, h('span', {}, T.data), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.data }, ...presetButtons));

  const range = (name, key, min, max, step, show, onChange) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: state[key], 'aria-label': name, onInput: () => { state[key] = +input.value; if (onChange) onChange(); render(); } });
    return { value, input, key, show, node: h('label', {}, h('span', {}, name, ' ', value), input) };
  };
  const own = () => { state.preset = 'own'; };
  const nRange = range(T.trials, 'n', 0, 60, 1, (v) => String(v), () => { own(); state.k = Math.min(state.k, state.n); });
  const kRange = range(T.hits, 'k', 0, 60, 1, (v) => String(v), own);
  const meanRange = range(T.priorMean, 'mean', 0.05, 0.95, 0.05, (v) => v.toFixed(2));
  const strengthRange = range(T.strength, 'strength', 0, 40, 1, (v) => (v === 0 ? T.flat : String(v)));
  const ranges = [nRange, kRange, meanRange, strengthRange];

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlmp__svg', role: 'img', 'aria-label': T.label });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlmp__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(presetNode, h('div', { class: 'mlgd__eta mlmp__ranges' }, ...ranges.map((r) => r.node)), h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  const text = (x, y, t, anchor = 'middle', cls = 'mlmp__label') => s('text', { class: cls, x, y, 'text-anchor': anchor }, t);
  const line = (ys, cls) => s('polyline', { class: cls, points: ys.map((v, i) => `${px(i / (ys.length - 1)).toFixed(1)},${py(v).toFixed(1)}`).join(' ') });

  function render() {
    presetButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(keys[i] === state.preset)));
    state.k = Math.min(state.k, state.n);
    kRange.input.max = String(state.n);
    kRange.input.value = String(state.k);
    nRange.input.value = String(state.n);
    for (const r of ranges) {
      r.value.textContent = r.show(state[r.key]);
      r.input.setAttribute('aria-valuetext', r.show(state[r.key]));
    }
    const { n, k, strength, mean } = state;
    const c = curves(n, k, strength, mean);
    const est = mle(n, k);
    const mapped = map(n, k, strength, mean);
    const pm = postMean(n, k, strength, mean);

    svg.replaceChildren(s('line', { class: 'mlmp__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }));
    for (const v of [0, 0.25, 0.5, 0.75, 1]) svg.append(text(px(v), Y0 + 16, v.toFixed(2)));
    svg.append(text((X0 + X1) / 2, H - 4, T.xAxis));
    svg.append(line(c.prior, 'mlmp__prior'), line(c.likelihood, 'mlmp__lik'), line(c.posterior, 'mlmp__post'));
    if (est !== null) svg.append(s('line', { class: 'mlmp__mle', x1: px(est), x2: px(est), y1: Y1 - 8, y2: Y0 }), text(px(est) + (est > 0.7 ? -4 : 4), Y1 - 12, T.mleTag, est > 0.7 ? 'end' : 'start', 'mlmp__tag mlmp__tag--mle'));
    svg.append(s('line', { class: 'mlmp__map', x1: px(mapped), x2: px(mapped), y1: Y1 + 6, y2: Y0 }), text(px(mapped) + (mapped > 0.7 ? -4 : 4), Y1 + 8, T.mapTag, mapped > 0.7 ? 'end' : 'start', 'mlmp__tag mlmp__tag--map'));
    svg.append(key(T.legendLik, 0), key(T.legendPrior, 1), key(T.legendPost, 2));

    const vals = [`${k} / ${n}`, f3(est), f3(mapped), f3(pm), strength === 0 ? T.flat : `${strength}`];
    cells.forEach((cell, i) => { cell.value.textContent = vals[i]; });
    svg.setAttribute('aria-label', T.summary(n, k, f3(est), f3(mapped)));
    status.textContent = T.status({ n, k, mle: f3(est), map: f3(mapped), flat: strength === 0, same: est !== null && Math.abs(est - mapped) < 0.0005, edge: est === 1 || est === 0 });
  }

  function key(label, i) {
    const x = X0 + 8 + i * 118;
    return s('g', {}, s('line', { class: ['mlmp__lik', 'mlmp__prior', 'mlmp__post'][i], x1: x, x2: x + 20, y1: 8, y2: 8 }), text(x + 26, 12, label, 'start'));
  }

  render();
}
