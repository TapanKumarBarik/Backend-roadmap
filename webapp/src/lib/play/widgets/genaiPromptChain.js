import { h, whole } from '../dom.js';
import { PLAY_GENAI_W } from '../../../config/play-genai-w.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';
import { gated, plain, pruned, simulate, transcript } from '../traces/genaiPromptChain.js';

export const SHEET = 'genaiw';
const T = PLAY_GENAI_W.chain;
const num = (x) => x.toLocaleString('en-US');
const pc = (x) => `${pyFixed(100 * x, 1)}%`;
const PRESETS = [
  { id: 'lesson', v: { k: 8, p: 90, d: 90, r: 2 } },
  { id: 'plain', v: { k: 8, p: 90, d: 0, r: 0 } },
  { id: 'good', v: { k: 8, p: 95, d: 0, r: 0 } }
];
const cache = new Map();
/** The lesson's simulation (40,000 runs, seed 0) for a position of the sliders, kept for the positions already seen. */
function sim(k, p, d, r) {
  const key = `${k}|${p}|${d}|${r}`;
  if (!cache.has(key)) cache.set(key, simulate(k, p, d, r));
  return cache.get(key);
}

/** Programs 1 and 2 of lesson 10 with sliders: the success of a chain of k stages with and without a retrying gate (the lesson's seeded simulation and the formulas) and the input tokens of a transcript chain against a pruned one. */
export function mount(body) {
  const state = { k: 8, p: 90, d: 90, r: 2 };
  const slider = (id, label, lo, hi, show) => {
    const value = h('b', { class: 'gw__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1', 'aria-label': label, onInput: () => { state[id] = whole(input.value, lo, hi, state[id]); render(); } });
    return { show() { value.textContent = show(state[id]); input.value = String(state[id]); input.setAttribute('aria-valuetext', show(state[id])); }, node: h('label', { class: 'gw__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sk = slider('k', T.k, 1, 10, (v) => String(v));
  const sp = slider('p', T.p, 50, 99, (v) => (v / 100).toFixed(2));
  const sd = slider('d', T.d, 0, 100, (v) => (v / 100).toFixed(2));
  const sr = slider('r', T.r, 0, 4, (v) => String(v));
  const presets = PRESETS.map((x) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, x.v); render(); } }, T.presets[x.id]));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gw__facts' });
  const tableBox = h('div', { class: 'gw__tablewrap' });
  const tokensBox = h('div', { class: 'gw__tablewrap' });

  body.append(h('p', { class: 'gw__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gw__btnrow', role: 'group', 'aria-label': T.presetsLabel }, h('span', { class: 'gw__hint' }, T.presetsLabel), ...presets),
    h('div', { class: 'gw__sliders' }, sk.node, sp.node, sd.node, sr.node), result, facts,
    h('h4', { class: 'gw__h' }, T.tableTitle), tableBox, h('h4', { class: 'gw__h' }, T.tokensTitle), tokensBox, h('p', { class: 'gw__hint' }, T.note));

  function render() {
    sk.show(); sp.show(); sd.show(); sr.show();
    const { k, r } = state;
    const p = state.p / 100;
    const d = state.d / 100;
    presets.forEach((b, j) => b.setAttribute('aria-pressed', String(Object.entries(PRESETS[j].v).every(([key, v]) => state[key] === v))));
    const noGate = sim(k, p, 0, 0);
    const gate = sim(k, p, d, r);
    const gf = gated(k, p, d, r);
    result.textContent = T.caption({ k, p, d, r, plain: pc(noGate.success), plainFormula: pc(plain(k, p)), gated: pc(gate.success), gatedFormula: pc(gf), calls: gate.calls.toFixed(2) });
    const t = transcript(k);
    const q = pruned(k);
    const fact = (label, value, how, share) => h('p', { class: 'gw__fact' }, h('span', { class: 'gw__factlabel' }, label), h('b', {}, value), share == null ? null : h('span', { class: 'gw__meter', 'aria-hidden': 'true' }, h('span', { style: `width:${Math.max(0, Math.min(100, share * 100)).toFixed(1)}%` })), h('small', {}, how));
    facts.replaceChildren(fact(T.noGate, pc(noGate.success), T.noGateHow(pc(noGate.success), pc(plain(k, p))), noGate.success),
      fact(T.withGate, pc(gate.success), T.withGateHow(pc(gate.success), pc(gf)), gate.success),
      fact(T.callsLabel, gate.calls.toFixed(2), T.callsHow(k)),
      fact(T.tokensLabel, num(t), T.tokensHow(q, (t / q).toFixed(2))));
    const ks = Array.from({ length: 10 }, (_, i) => i + 1);
    tableBox.replaceChildren(h('table', { class: 'gw__table' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...ks.map((x) => h('tr', { class: x === k ? 'is-now' : '' }, h('th', { scope: 'row' }, String(x)), h('td', {}, pc(plain(x, p))), h('td', {}, pc(gated(x, p, d, r))))))));
    tokensBox.replaceChildren(h('table', { class: 'gw__table' }, h('thead', {}, h('tr', {}, ...T.tokensHead.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...[1, 2, 3, 4, 6, 8].map((x) => h('tr', { class: x === k ? 'is-now' : '' }, h('th', { scope: 'row' }, String(x)), h('td', {}, num(transcript(x))), h('td', {}, num(pruned(x))), h('td', {}, (transcript(x) / pruned(x)).toFixed(2)))))));
  }
  render();
}
