import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { experiment } from '../ml/leak.js';

export const SHEET = 'ml';
const T = PLAY_ML.leak;

const FEATURES = [10, 50, 100, 300, 1000, 2000];
const W = 520;
const H = 250;
const X0 = 46;
const X1 = 508;
const Y0 = 206;
const Y1 = 16;
const LOW = 0.3;
const HIGH = 1;
const py = (v) => Y0 - ((v - LOW) / (HIGH - LOW)) * (Y0 - Y1);
const f3 = (x) => x.toFixed(3);

/** Choose the best features of pure noise before or inside cross-validation: only the second tells the truth, which is 0.5 because the labels are random. */
export function mount(body) {
  const state = { n: 60, p: 4, k: 10, seed: 1 };

  const slider = (name, min, max, step, key, show) => {
    const value = h('b');
    const input = h('input', { type: 'range', min, max, step, value: state[key], 'aria-label': name, onInput: () => { state[key] = +input.value; render(); } });
    return { value, input, show, key, node: h('label', {}, h('span', {}, name, ' ', value), input) };
  };
  const sliders = [
    slider(T.samples, 40, 200, 20, 'n', (v) => String(v)),
    slider(T.features, 0, FEATURES.length - 1, 1, 'p', (v) => String(FEATURES[v])),
    slider(T.kept, 1, 50, 1, 'k', (v) => String(v)),
  ];
  const again = h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { state.seed += 1; render(); } }, T.again);
  const controls = h('div', { class: 'mlgd__eta mlsp__control' }, ...sliders.map((x) => x.node), again);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlsp__svg mllk__svg', role: 'img', 'aria-label': T.label });
  const cells = T.cells.map((name) => ({ name, value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlsp__grid mllk__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, h('span', {}, c.name), c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(controls, h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  const label = (x, y, text, anchor = 'middle', cls = 'mllk__label') => s('text', { class: cls, x, y, 'text-anchor': anchor }, text);

  function render() {
    const p = FEATURES[state.p];
    for (const sl of sliders) {
      sl.value.textContent = sl.show(state[sl.key]);
      sl.input.setAttribute('aria-valuetext', sl.show(state[sl.key]));
    }
    const k = Math.min(state.k, p);
    const e = experiment(state.n, p, k, 6, state.seed);

    svg.replaceChildren();
    for (const v of [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) svg.append(s('line', { class: 'mllk__grid', x1: X0, x2: X1, y1: py(v), y2: py(v) }), label(X0 - 6, py(v) + 4, v.toFixed(1), 'end'));
    const bars = [
      { x: 110, value: e.leaky, sd: e.leakySd, cls: 'mllk__bar mllk__bar--leak', name: T.leakyName },
      { x: 300, value: e.honest, sd: e.honestSd, cls: 'mllk__bar mllk__bar--honest', name: T.honestName },
    ];
    for (const b of bars) {
      svg.append(s('rect', { class: b.cls, x: b.x, y: py(b.value), width: 100, height: Y0 - py(b.value) }));
      svg.append(s('line', { class: 'mllk__whisker', x1: b.x + 50, x2: b.x + 50, y1: py(Math.min(HIGH, b.value + b.sd)), y2: py(Math.max(LOW, b.value - b.sd)) }));
      svg.append(label(b.x + 50, py(Math.min(HIGH, b.value + b.sd)) - 6, f3(b.value)), label(b.x + 50, Y0 + 18, b.name));
    }
    svg.append(s('line', { class: 'mllk__truth', x1: X0, x2: X1, y1: py(0.5), y2: py(0.5) }), label(X1, py(0.5) - 5, T.truthLabel, 'end'));
    svg.setAttribute('aria-label', T.summarySvg(f3(e.leaky), f3(e.honest)));

    const values = [f3(e.leaky), f3(e.honest), '0.500'];
    cells.forEach((c, i) => { c.value.textContent = values[i]; });
    status.textContent = T.status(state.n, p, k, e.draws, f3(e.leaky), f3(e.honest), e.leaky - 0.5 > 0.08);
  }

  render();
}
