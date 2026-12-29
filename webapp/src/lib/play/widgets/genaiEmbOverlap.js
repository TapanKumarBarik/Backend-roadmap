import { h, whole } from '../dom.js';
import { PLAY_GENAI_X } from '../../../config/play-genai-x.js';
import { ANSWERS, N, OVERLAPS, WINDOW, cost, holder, survives, windows } from '../traces/genaiEmbOverlap.js';
import { pyFixed } from '../traces/genaiEmbMath.js';

export const SHEET = 'genaix';
const T = PLAY_GENAI_X.overlap;
const num = (x) => x.toLocaleString('en-US');
const MAX_LANES = 8;

/** Section 4 of lesson 08: windows of W tokens with overlap O over a 2,000-token document, an answer of L tokens that the reader slides along, and the exact survival of an answer over every start position. */
export function mount(body) {
  const state = { W: WINDOW, O: 16, L: 33, x: 40 };
  let tableFor = 0;
  const slide = (key, label, min, max, step = 1) => {
    const value = h('b', { class: 'gx__mono' });
    const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': label, onInput: () => { state[key] = whole(input.value, min, Number(input.max), state[key]); render(); } });
    return { key, value, input, node: h('label', { class: 'gx__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sliders = [slide('W', T.window, 16, 128, 8), slide('O', T.overlap, 0, 112), slide('L', T.answer, 1, 128), slide('x', T.where, 0, 300)];
  const presets = [['none', 0], ['o16', 16], ['o32', 32]].map(([id, O]) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, { W: WINDOW, O, L: 33 }); render(); } }, T.presets[id]));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const strip = h('div', { class: 'gx__windows', role: 'img' });
  const stripCaption = h('p', { class: 'gx__hint' });
  const facts = h('div', { class: 'gx__facts' });
  const tableBox = h('div', { class: 'gx__tablewrap' });

  body.append(h('p', { class: 'gx__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gx__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gx__hint' }, T.presetsLabel), ...presets),
    h('div', { class: 'gx__sliders' }, ...sliders.map((s) => s.node)), result, stripCaption, strip, facts,
    h('h4', { class: 'gx__h' }, T.tableTitle), tableBox, h('p', { class: 'gx__hint' }, T.note));

  function render() {
    state.O = Math.min(state.O, state.W - 16);
    state.L = Math.min(state.L, state.W);
    const { chunks, stride, inflation } = cost(N, state.W, state.O);
    const view = state.W + 3 * stride;
    state.x = Math.min(state.x, view - state.L);
    const limits = { W: [16, 128], O: [0, state.W - 16], L: [1, state.W], x: [0, view - state.L] };
    for (const s of sliders) {
      s.input.max = String(limits[s.key][1]);
      s.input.value = String(state[s.key]);
      s.value.textContent = String(state[s.key]);
      s.input.setAttribute('aria-valuetext', `${state[s.key]} tokens`);
    }
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(state.W === WINDOW && state.O === [0, 16, 32][i] && state.L === 33)));

    const ws = windows(N, state.W, state.O);
    const k = holder(ws, state.x, state.L);
    result.textContent = k >= 0 ? T.holds(state.L, state.x, k, ...ws[k]) : T.cut(state.L, state.x);
    const shown = ws.map((w, i) => ({ i, w })).filter(({ w }) => w[0] < view);
    const lanes = Math.min(MAX_LANES, Math.ceil(state.W / stride));
    strip.setAttribute('aria-label', `${T.stripLabel(view)}. ${result.textContent}`);
    stripCaption.textContent = T.stripLabel(view);
    strip.style.setProperty('--lanes', String(lanes));
    strip.replaceChildren(...shown.map(({ i, w }) => h('span', { class: `gx__win${i === k ? ' is-holds' : ''}`, title: T.windowName(i, w[0], w[1]),
      style: `left: ${(w[0] / view * 100).toFixed(3)}%; width: ${((Math.min(w[1], view) - w[0]) / view * 100).toFixed(3)}%; top: calc(${i % lanes} * var(--lane))` }, String(i))),
    h('span', { class: `gx__answer${k >= 0 ? '' : ' is-cut'}`, style: `left: ${(state.x / view * 100).toFixed(3)}%; width: ${(state.L / view * 100).toFixed(3)}%` }, k >= 0 ? '' : 'cut'));

    const kept = survives(N, state.W, state.O, state.L);
    const fact = (label, v, how) => h('p', { class: 'gx__fact' }, h('span', { class: 'gx__factlabel' }, label), h('b', {}, v), h('small', {}, how));
    facts.replaceChildren(fact(T.facts.chunks, num(chunks), T.chunksHow(stride)), fact(T.facts.inflation, `${pyFixed(inflation, 2)} x`, T.inflationHow),
      fact(T.facts.survival, `${pyFixed(kept, 3)}`, T.survivalHow(state.L)), fact(T.facts.sure, T.sureValue(state.O + 1), T.sureHow));

    if (tableFor !== state.W) {
      tableFor = state.W;
      const rowsO = OVERLAPS.filter((o) => o <= state.W - 16);
      tableBox.replaceChildren(h('table', { class: 'gx__table' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ...rowsO.map((o) => { const c = cost(N, state.W, o); return h('tr', {}, h('th', { scope: 'row' }, String(o)), h('td', {}, num(c.chunks)), h('td', {}, pyFixed(c.inflation, 2)),
          ...ANSWERS.map((L) => h('td', {}, L > state.W ? '-' : pyFixed(survives(N, state.W, o, L), 3)))); }))));
    }
  }
  render();
}
