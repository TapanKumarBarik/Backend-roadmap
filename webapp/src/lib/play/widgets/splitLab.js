import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { GDP, MODELS, evaluate } from '../ml/splitStory.js';

export const SHEET = 'ml';
const T = PLAY_ML.split;

const W = 520;
const H = 250;
const X0 = 52;
const X1 = 508;
const Y0 = 206;
const Y1 = 14;
const LOW = 2000;
const HIGH = 14000;

const px = (i) => X0 + (i / (GDP.length - 1)) * (X1 - X0);
const py = (v) => Y0 - ((v - LOW) / (HIGH - LOW)) * (Y0 - Y1);
const fmt = (x) => Math.round(x).toLocaleString('en-US');
const fmt1 = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmtR2 = (x) => (x < -99 ? '< -99' : x.toFixed(3).replace('-', '\u2212'));

/** Predict US real GDP from the quarter number with one of three models, and test it on a random part of the quarters or on the last part. */
export function mount(body) {
  const state = { split: 'random', model: 'nearest', share: 25, seed: 1 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labelOf, key) => {
    const buttons = keys.map((k) => button(labelOf(k), () => { state[key] = k; render(); }));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const splitSeg = seg(T.split, Object.keys(T.splits), (k) => T.splits[k], 'split');
  const modelSeg = seg(T.model, MODELS, (k) => T.models[k], 'model');
  const shuffle = button(T.shuffle, () => { state.seed += 1; render(); });
  const shareValue = h('b');
  const shareInput = h('input', { type: 'range', min: 10, max: 50, step: 5, value: state.share, 'aria-label': T.share, onInput: () => { state.share = +shareInput.value; render(); } });
  const control = h('div', { class: 'mlgd__eta mlsp__control' }, h('label', {}, h('span', {}, T.share, ' ', shareValue), shareInput), shuffle);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlsp__svg', role: 'img', 'aria-label': T.label });
  const cells = T.cells.map((name) => ({ name, span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlsp__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const legend = h('p', { class: 'mlgd__hint' }, T.legend);
  body.replaceChildren(h('div', { class: 'lec-controls' }, splitSeg.node, modelSeg.node), control, h('div', { class: 'mlfit__stage' }, svg), legend, grid, status);

  const label = (x, y, text, anchor = 'middle') => s('text', { class: 'mlsp__label', x, y, 'text-anchor': anchor }, text);

  function render() {
    for (const sg of [splitSeg, modelSeg]) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(sg.keys[i] === state[sg.key])));
    shareValue.textContent = `${state.share}%`;
    shareInput.setAttribute('aria-valuetext', `${state.share}%`);
    shuffle.hidden = state.split !== 'random';
    const r = evaluate(state.model, state.split, state.share / 100, state.seed);

    svg.replaceChildren();
    svg.append(s('line', { class: 'mlsp__axis', x1: X0, x2: X1, y1: Y0, y2: Y0 }), s('line', { class: 'mlsp__axis', x1: X0, x2: X0, y1: Y0, y2: Y1 }));
    for (const v of [4000, 8000, 12000]) svg.append(s('line', { class: 'mlsp__grid', x1: X0, x2: X1, y1: py(v), y2: py(v) }), label(X0 - 6, py(v) + 4, fmt(v), 'end'));
    for (const year of [1959, 1979, 1999]) svg.append(label(px((year - 1959) * 4), Y0 + 18, String(year)));
    svg.append(label(X0 - 6, Y1 - 2, 'GDP', 'end'));
    if (state.model === 'line') svg.append(s('line', { class: 'mlsp__fit', x1: px(0), x2: px(GDP.length - 1), y1: py(r.predict(0)), y2: py(r.predict(GDP.length - 1)) }));
    r.train.forEach((i) => svg.append(s('circle', { class: 'mlsp__train', cx: px(i), cy: py(GDP[i]), r: 2.4 })));
    r.test.forEach((i, k) => {
      svg.append(s('line', { class: 'mlsp__miss', x1: px(i), x2: px(i), y1: py(GDP[i]), y2: Math.min(Math.max(py(r.predTest[k]), Y1 - 8), Y0 + 8) }));
      svg.append(s('circle', { class: 'mlsp__test', cx: px(i), cy: py(GDP[i]), r: 3.4 }));
    });

    const vals = [`${r.test.length} of ${GDP.length}`, fmtR2(r.r2Train), fmtR2(r.r2Test), fmt(r.errorTest)];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    status.textContent = state.split === 'random' ? T.randomStatus(fmtR2(r.r2Test)) : T.timeStatus(fmtR2(r.r2Test), fmt1(r.trainMax), fmt1(r.testMin), fmt1(r.testMax));
  }

  render();
}
