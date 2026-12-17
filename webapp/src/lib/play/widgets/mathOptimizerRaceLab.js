import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { GOAL, STEPS, race, tuned } from '../ml/m2OptimizerRace.js';

export const SHEET = 'ml';
const T = PLAY_ML.m2race;

const W = 520;
const H = 270;
const X0 = 50;
const X1 = 508;
const Y0 = 220;
const Y1 = 14;
const DECADES = 10; // the chart shows the loss share from 1 down to 1e-10
const LRS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5];
const PRESETS = [['aligned', 2, 0, 4], ['turned', 2, 30, 4], ['round', 0, 0, 4], ['sharp', 3, 30, 4]];
const KEYS = ['gd', 'momentum', 'adam'];

const px = (k) => X0 + (k / STEPS) * (X1 - X0);
const py = (share) => {
  const d = Math.min(DECADES, Math.max(0, -Math.log10(Math.max(share, 1e-300))));
  return Y1 + (d / DECADES) * (Y0 - Y1);
};

/** Gradient descent, tuned momentum and Adam on the same bowl: set how stretched it is and how it is turned, and read how many steps each needs to lose a millionth of its loss. */
export function mount(body) {
  const state = { e: 2, angle: 0, lr: 4 };

  const slider = (key, label, lo, hi, step, show) => {
    const value = h('b');
    const input = h('input', { type: 'range', min: lo, max: hi, step, value: state[key], 'aria-label': label, onInput: () => { state[key] = +input.value; render(); } });
    return { value, input, key, label, show, node: h('label', {}, h('span', {}, label, ' ', value), input) };
  };
  const sliders = [
    slider('e', T.kappa, 0, 3, 0.1, () => String(Number((10 ** state.e).toPrecision(3)))),
    slider('angle', T.angle, 0, 90, 5, () => `${state.angle}°`),
    slider('lr', T.lr, 0, LRS.length - 1, 1, () => String(LRS[state.lr]))
  ];
  const presets = PRESETS.map(([key, e, angle, lr]) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick: () => { Object.assign(state, { e, angle, lr }); render(); } }, T.presets[key]));

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlor__svg', role: 'img', 'aria-label': T.label });
  const grid = h('div', { class: 'mlfit__grid4 mlor__grid' }, ...KEYS.map((k) => h('div', { class: 'mlfit__cell' }, h('span', {}, T.names[k]), h('b'))));
  const cells = [...grid.querySelectorAll('b')];
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-controls' }, ...presets), h('div', { class: 'mlgd__eta mlor__sliders' }, ...sliders.map((x) => x.node)),
    h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  const text = (x, y, t, anchor = 'middle', cls = 'mlor__label') => s('text', { class: cls, x, y, 'text-anchor': anchor }, t);

  function render() {
    for (const sl of sliders) {
      sl.input.value = state[sl.key];
      sl.value.textContent = sl.show();
      sl.input.setAttribute('aria-valuetext', `${sl.label} ${sl.value.textContent}`);
    }
    const kappa = 10 ** state.e;
    const lr = LRS[state.lr];
    const r = race(kappa, state.angle, lr);

    svg.replaceChildren(s('line', { class: 'mlor__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }), s('line', { class: 'mlor__axis', x1: X0, x2: X0, y1: Y1, y2: Y0 }));
    for (let d = 0; d <= DECADES; d += 2) {
      svg.append(s('line', { class: 'mlor__rule', x1: X0, x2: X1, y1: py(10 ** -d), y2: py(10 ** -d) }), text(X0 - 6, py(10 ** -d) + 4, d === 0 ? '1' : `1e-${d}`, 'end'));
    }
    svg.append(s('line', { class: 'mlor__goal', x1: X0, x2: X1, y1: py(GOAL), y2: py(GOAL) }), text(X1, py(GOAL) - 4, T.goal, 'end'));
    for (const k of [0, 200, 400, 600]) svg.append(text(px(k), Y0 + 16, String(k)));
    svg.append(text((X0 + X1) / 2, H - 6, T.xAxis));
    for (const key of KEYS) {
      const pts = r.series[key].map((v, k) => `${px(k).toFixed(1)},${py(v).toFixed(1)}`);
      svg.append(s('polyline', { class: `mlor__line mlor__${key}`, points: pts.join(' ') }));
    }

    KEYS.forEach((key, i) => { cells[i].textContent = r.steps[key] === null ? T.never(STEPS) : String(r.steps[key]); });
    const t = tuned(kappa);
    status.textContent = T.summary(String(Number(kappa.toPrecision(3))), String(Number(t.gdStep.toPrecision(3))), String(Number(t.momentum.toPrecision(3))), String(lr));
  }

  render();
}
