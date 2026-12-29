import { h, whole } from '../dom.js';
import { PLAY_GENAI_W } from '../../../config/play-genai-w.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';
import { N_COLUMNS, effect, majorityTwoWay, plurality } from '../traces/genaiPromptVote.js';

export const SHEET = 'genaiw';
const T = PLAY_GENAI_W.vote;
const PRESETS = [0.1, 0.2, 0.3, 0.45, 0.55, 0.7, 0.9];
const three = (x) => pyFixed(x, 3);
const cache = new Map();
/** The lesson's simulation (20,000 trials, seed 0) for a position of the sliders, kept for the positions already seen. */
function sim(p, n, k) {
  const key = `${p}|${n}|${k}`;
  if (!cache.has(key)) cache.set(key, plurality(p, n, k));
  return cache.get(key);
}

/** The worked example of lesson 05 with sliders for p, the chains drawn and how the wrong answers spread: the exact majority sum and the lesson's seeded plurality simulation. */
export function mount(body) {
  const state = { pct: 30, i: 2, k: 10 }; // n = 2 i + 1
  const nOf = () => 2 * state.i + 1;
  const slider = (id, label, lo, hi, show) => {
    const value = h('b', { class: 'gw__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1', 'aria-label': label, onInput: () => { state[id] = whole(input.value, lo, hi, state[id]); render(); } });
    return { show() { value.textContent = show(state[id]); input.value = String(state[id]); input.setAttribute('aria-valuetext', show(state[id])); }, node: h('label', { class: 'gw__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sp = slider('pct', T.p, 1, 99, (v) => (v / 100).toFixed(2));
  const sn = slider('i', T.n, 0, 15, (v) => String(2 * v + 1));
  const sk = slider('k', T.k, 1, 20, (v) => String(v));
  const presets = PRESETS.map((v) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.pct = Math.round(v * 100); render(); } }, v.toFixed(2)));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gw__facts' });
  const tableBox = h('div', { class: 'gw__tablewrap' });

  body.append(h('p', { class: 'gw__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gw__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gw__hint' }, T.presetsLabel), ...presets),
    h('div', { class: 'gw__sliders' }, sp.node, sn.node, sk.node), result, facts,
    h('h4', { class: 'gw__h' }, T.tableTitle), tableBox, h('p', { class: 'gw__hint' }, T.note));

  function render() {
    sp.show(); sn.show(); sk.show();
    const p = state.pct / 100;
    const n = nOf();
    presets.forEach((b, j) => b.setAttribute('aria-pressed', String(Math.round(PRESETS[j] * 100) === state.pct)));
    const two = majorityTwoWay(p, n);
    const spread = sim(p, n, state.k);
    result.textContent = T.caption(p, n, state.k, three(two), three(spread));
    const fact = (label, value, how, share) => h('p', { class: 'gw__fact' }, h('span', { class: 'gw__factlabel' }, label), h('b', {}, value), h('span', { class: 'gw__meter', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.max(0, Math.min(100, share * 100)).toFixed(1)}%` })), h('small', {}, how));
    facts.replaceChildren(fact(T.one, three(p), T.oneHow, p),
      fact(T.two, three(two), T.twoHow(T.verdicts[effect(p, two)]), two),
      fact(T.spread(state.k), three(spread), T.spreadHow(T.verdicts[effect(p, spread)]), spread));
    tableBox.replaceChildren(h('table', { class: 'gw__table' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {},
        h('tr', {}, h('th', { scope: 'row' }, T.rowTwo), ...N_COLUMNS.map((c) => h('td', { class: c === n ? 'is-now' : '' }, three(majorityTwoWay(p, c))))),
        h('tr', {}, h('th', { scope: 'row' }, T.rowSpread(state.k)), ...N_COLUMNS.map((c) => h('td', { class: c === n ? 'is-now' : '' }, three(sim(p, c, state.k))))))));
  }
  render();
}
