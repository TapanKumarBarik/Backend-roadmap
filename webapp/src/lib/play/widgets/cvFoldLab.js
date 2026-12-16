import { h, s } from '../dom.js';
import { PLAY_ML } from '../../../config/play-ml.js';
import { K_MAX, K_MIN, MODELS, SPLITS, evaluate, overShuffles } from '../ml/cvFolds.js';

export const SHEET = 'ml';
const T = PLAY_ML.cvfold;

const W = 520;
const H = 230;
const X0 = 44;
const X1 = 510;
const Y0 = 190;
const Y1 = 16;
const py = (v) => Y0 - v * (Y0 - Y1);
const f3 = (x) => x.toFixed(3);

/** Cut the 150 iris flowers into k folds, score every fold, and see the mean, the spread of the folds and the usual error bar move with the model, the splitter and k. */
export function mount(body) {
  const state = { model: 'one', split: 'file', k: 3, seed: 1 };

  const button = (label, onClick) => h('button', { class: 'ui-btn ui-btn--sm', type: 'button', onClick }, label);
  const seg = (name, keys, labelOf, key) => {
    const buttons = keys.map((k) => button(labelOf(k), () => { state[key] = k; render(); }));
    return { buttons, keys, key, node: h('div', { class: 'lec-field' }, h('span', {}, name), h('div', { class: 'lec-seg', role: 'group', 'aria-label': name }, ...buttons)) };
  };
  const splitSeg = seg(T.split, SPLITS, (k) => T.splits[k], 'split');
  const modelSeg = seg(T.model, MODELS, (k) => T.models[k], 'model');
  const again = button(T.again, () => { state.seed += 1; render(); });
  const kValue = h('b');
  const kInput = h('input', { type: 'range', min: K_MIN, max: K_MAX, step: 1, value: state.k, 'aria-label': T.k, onInput: () => { state.k = +kInput.value; render(); } });
  const control = h('div', { class: 'mlgd__eta mlcv__control' }, h('label', {}, h('span', {}, T.k, ' ', kValue), kInput), again);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mlfit__svg mlcv__svg', role: 'img', 'aria-label': T.label });
  const cells = T.cells.map((name) => ({ span: h('span', {}, name), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4 mlcv__grid' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  body.replaceChildren(h('div', { class: 'lec-controls' }, splitSeg.node, modelSeg.node), control, h('div', { class: 'mlfit__stage' }, svg), h('p', { class: 'mlgd__hint' }, T.legend), grid, status);

  const text = (x, y, t, anchor = 'middle') => s('text', { class: 'mlcv__label', x, y, 'text-anchor': anchor }, t);

  function render() {
    for (const sg of [splitSeg, modelSeg]) sg.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(sg.keys[i] === state[sg.key])));
    kValue.textContent = String(state.k);
    kInput.setAttribute('aria-valuetext', `${state.k} folds`);
    again.style.display = state.split === 'file' ? 'none' : '';
    const r = evaluate(state.model, state.k, state.split, state.seed);

    svg.replaceChildren();
    for (const v of [0, 0.5, 1]) svg.append(s('line', { class: v === 0 ? 'mlcv__axis' : 'mlcv__grid', x1: X0, x2: X1, y1: py(v), y2: py(v) }), text(X0 - 6, py(v) + 4, v.toFixed(1), 'end'));
    const slot = (X1 - X0) / state.k;
    const bw = Math.max(3, slot * 0.7);
    svg.append(s('rect', { class: 'mlcv__band', x: X0, width: X1 - X0, y: py(Math.min(1, r.mean + r.bar)), height: Math.max(1, py(Math.max(0, r.mean - r.bar)) - py(Math.min(1, r.mean + r.bar))) }));
    r.folds.forEach((fold, i) => {
      const x = X0 + slot * i + (slot - bw) / 2;
      svg.append(s('rect', { class: 'mlcv__bar', x, width: bw, y: py(fold.acc), height: Math.max(1.5, Y0 - py(fold.acc)) }));
      if (state.k <= 10) svg.append(text(x + bw / 2, Y0 + 16, String(i + 1)), text(x + bw / 2, Math.max(py(fold.acc) - 4, Y1 + 6), fold.acc.toFixed(2)));
    });
    svg.append(s('line', { class: 'mlcv__mean', x1: X0, x2: X1, y1: py(r.mean), y2: py(r.mean) }));
    svg.append(text(X1, Y1 - 4, T.meanLabel(f3(r.mean)), 'end'));
    if (state.k > 10) svg.append(text((X0 + X1) / 2, Y0 + 16, T.manyFolds(state.k)));

    const trainRows = r.folds[0].trainSize;
    const vals = [`${state.k} (${trainRows} rows each)`, f3(r.mean), f3(r.spread), `±${f3(r.bar)}`];
    cells.forEach((c, i) => { c.value.textContent = vals[i]; });
    const low = r.folds.filter((x) => x.acc === r.low).length;
    status.textContent = state.split === 'file' && r.low === 0 && state.k < 10
      ? T.fileZero(state.k, f3(r.mean))
      : T.summary(f3(r.low), f3(r.high), low, state.split === 'file' ? '' : T.seedNote(f3(overShuffles(state.model, state.k, state.split).spread)));
  }

  render();
}
