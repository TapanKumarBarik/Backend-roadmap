import { h, whole } from '../dom.js';
import { PLAY_GENAI_Y } from '../../../config/play-genai-y.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';
import { OUTLIER, merge } from '../traces/genaiRagFusion.js';

export const SHEET = 'genaiy';
const T = PLAY_GENAI_Y.fusion;
const four = (x) => pyFixed(x, 4);
const two = (x) => pyFixed(x, 2);
const three = (x) => pyFixed(x, 3);

/** Lesson 07's five chunks merged two ways: by rank (reciprocal rank fusion, k) and by score (convex combination of min-max scores, alpha), with the stuffed page F that can be added. */
export function mount(body) {
  const state = { k: 60, a20: 10, outlier: false }; // alpha = a20 / 20
  const slider = (label, lo, hi, step, get, set, show) => {
    const value = h('b', { class: 'gy__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { set(whole(input.value, lo, hi, get())); render(); } });
    return { show() { value.textContent = show(get()); input.value = String(get()); input.setAttribute('aria-valuetext', show(get())); }, node: h('label', { class: 'gy__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const kSlider = slider(T.kLabel, 1, 200, 1, () => state.k, (v) => { state.k = v; }, (v) => String(v));
  const aSlider = slider(T.alphaLabel, 0, 20, 1, () => state.a20, (v) => { state.a20 = v; }, (v) => two(v / 20));
  const presets = [
    { id: 'k60', apply: () => { state.k = 60; }, on: () => state.k === 60 },
    { id: 'k1', apply: () => { state.k = 1; }, on: () => state.k === 1 },
    { id: 'a5', apply: () => { state.a20 = 10; }, on: () => state.a20 === 10 },
    { id: 'a8', apply: () => { state.a20 = 16; }, on: () => state.a20 === 16 }
  ].map(({ id, apply, on }) => ({ on, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { apply(); render(); } }, T.presets[id]) }));
  const outlierBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.outlier = !state.outlier; render(); } });
  const caption = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const inputsBox = h('div', { class: 'gy__tablewrap' });
  const rrfTitle = h('h4', { class: 'gy__h' });
  const rrfBox = h('div', { class: 'gy__tablewrap' });
  const rrfFact = h('p', { class: 'gy__hint' });
  const cvxTitle = h('h4', { class: 'gy__h' });
  const cvxBox = h('div', { class: 'gy__tablewrap' });
  const cvxFact = h('p', { class: 'gy__hint' });

  body.append(h('p', { class: 'gy__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gy__sliders' }, kSlider.node, aSlider.node),
    h('div', { class: 'gy__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gy__hint' }, T.presetsLabel), ...presets.map((p) => p.el), outlierBtn),
    caption, h('h4', { class: 'gy__h' }, T.inputsTitle), inputsBox,
    rrfTitle, rrfBox, rrfFact, h('p', { class: 'gy__hint' }, T.rrfNote),
    cvxTitle, cvxBox, cvxFact, h('p', { class: 'gy__hint' }, T.cvxNote));

  const table = (head, rows, extra = '') => h('table', { class: `gy__table ${extra}` }, h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows));
  const listTable = (list, digits) => table(T.listHead, list.map((r, i) => h('tr', { class: i === 0 ? 'is-now' : '' }, h('th', { scope: 'row' }, String(i + 1), i === 0 ? h('small', {}, T.first) : null), h('td', {}, r.id), h('td', {}, digits(r.score)))));

  function render() {
    kSlider.show(); aSlider.show();
    const alpha = state.a20 / 20;
    presets.forEach((p) => p.el.setAttribute('aria-pressed', String(p.on())));
    outlierBtn.textContent = state.outlier ? T.outlierOff : T.outlierOn;
    outlierBtn.setAttribute('aria-pressed', String(state.outlier));
    outlierBtn.title = T.outlierHint;
    const m = merge(state.outlier, state.k, alpha);
    const [r0, r1] = m.rrf;
    const [c0, c1] = m.convex;
    caption.textContent = T.caption(state.k, two(alpha), r0.id, four(r0.score), c0.id, four(c0.score), r0.id === c0.id);
    const ids = Object.keys(m.bm25);
    inputsBox.replaceChildren(table(T.inputsHead, ids.map((id) => h('tr', { class: id === OUTLIER.id ? 'is-now' : '' }, h('th', { scope: 'row' }, id),
      h('td', {}, m.bm25[id].toFixed(1), h('small', {}, `(${m.rb[id]})`)), h('td', {}, m.dense[id].toFixed(2), h('small', {}, `(${m.rd[id]})`)),
      h('td', {}, three(m.nb[id])), h('td', {}, three(m.nd[id])))), 'gy__table--grid'));
    rrfTitle.textContent = T.rrfTitle(state.k);
    rrfBox.replaceChildren(listTable(m.rrf, four));
    rrfFact.textContent = T.margin(r0.id, r1.id, four(r0.score - r1.score));
    cvxTitle.textContent = T.cvxTitle(two(alpha));
    cvxBox.replaceChildren(listTable(m.convex, four));
    cvxFact.textContent = T.margin(c0.id, c1.id, four(c0.score - c1.score));
  }
  render();
}
