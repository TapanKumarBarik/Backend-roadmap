import { h, whole } from '../dom.js';
import { PLAY_GENAI_U } from '../../../config/play-genai-u.js';
import { LAB_STEPS, PROGRAM2, crash, stepNames, table } from '../traces/genaiLcCrash.js';

export const SHEET = 'genaiu';
const T = PLAY_GENAI_U.crash;

/** A crash in step k of an n-step job: the calls a chain makes when it is run again and the calls a checkpointed graph makes when it is resumed, with the lab's table beside them. */
export function mount(body) {
  const state = { n: LAB_STEPS, k: LAB_STEPS, p2: false };
  const slider = (label, key, lo, hi) => {
    const value = h('b', { class: 'gu__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1', 'aria-label': label, onInput: () => { state[key] = whole(input.value, 1, 10, state[key]); state.p2 = false; render(); } });
    return { value, input, node: h('label', { class: 'gu__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const nSlide = slider(T.steps, 'n', 2, 10);
  const kSlide = slider(T.at, 'k', 1, 10);
  const preset = (text, n, p2) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.n = n; state.k = n; state.p2 = p2; render(); } }, text);
  const presets = [preset(T.lab, LAB_STEPS, false), preset(T.program2, PROGRAM2.length, true)];
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const rows = h('div', { class: 'gu__pair' });
  const facts = h('div', { class: 'gu__facts' });
  const tableBox = h('div', { class: 'gu__tablewrap' });
  const hint = h('p', { class: 'gu__hint' });

  body.append(h('p', { class: 'gu__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gu__btnrow', role: 'group', 'aria-label': T.presets }, h('span', { class: 'gu__hint' }, T.presets), ...presets),
    h('div', { class: 'gu__sliders' }, nSlide.node, kSlide.node), result, rows, facts, hint,
    h('h4', { class: 'gu__h' }, T.tableTitle), tableBox, h('p', { class: 'gu__hint' }, T.note));

  const chip = (name, mark, extra) => {
    const label = mark === 'fails' ? T.chipFails(name) : mark === 'again' ? T.chipAgain(name) : name;
    return h('li', { class: `gu__chip${mark ? ` is-${mark}` : ''}${extra || ''}`, 'aria-label': label }, h('b', {}, name), mark ? h('small', {}, T[mark]) : null);
  };
  const lane = (title, items) => h('div', { class: 'gu__lane' }, h('span', { class: 'gu__lanelabel' }, title), h('ol', { class: 'gu__chips' }, ...items));

  function render() {
    state.k = Math.min(state.k, state.n);
    const names = stepNames(state.n, state.p2);
    const c = crash(state.n, state.k, names);
    nSlide.value.textContent = String(state.n); nSlide.input.value = String(state.n);
    kSlide.input.max = String(state.n); kSlide.input.value = String(state.k); kSlide.value.textContent = String(state.k);
    nSlide.input.setAttribute('aria-valuetext', `${state.n} steps`);
    kSlide.input.setAttribute('aria-valuetext', `step ${state.k} of ${state.n}`);
    presets.forEach((b, i) => b.setAttribute('aria-pressed', String(i === 0 ? !state.p2 && state.n === LAB_STEPS : state.p2)));
    result.textContent = T.result(c.n, c.k, c.chain.calls, c.graph.calls);
    const first = c.first.map((x) => chip(x.name, x.fails ? 'fails' : ''));
    rows.replaceChildren(
      h('div', { class: 'gu__block' }, h('h4', { class: 'gu__h' }, T.chainTitle), lane(T.run1, first), lane(T.run2Chain, c.chain.second.map((x) => chip(x.name, x.again ? 'again' : '')))),
      h('div', { class: 'gu__block' }, h('h4', { class: 'gu__h' }, T.graphTitle), lane(T.run1, c.first.map((x) => chip(x.name, x.fails ? 'fails' : ''))), lane(T.run2Graph, c.graph.second.map((x) => chip(x.name, x.again ? 'again' : '')))));
    const fact = (label, value, how) => h('p', { class: 'gu__fact' }, h('span', { class: 'gu__factlabel' }, label), h('b', {}, value), h('small', {}, how));
    facts.replaceChildren(
      fact(`${T.factCalls}: chain`, String(c.chain.calls), T.factCallsHow('chain', c.clean)), fact(`${T.factCalls}: graph`, String(c.graph.calls), T.factCallsHow('graph', c.clean)),
      fact(`${T.factAgain}: chain`, String(c.chain.finishedAgain), T.factAgainHow('chain', c.chain.finishedAgain)), fact(`${T.factAgain}: graph`, String(c.graph.finishedAgain), T.factAgainHow('graph', 0)));
    hint.textContent = state.p2 ? T.program2Hint : '';
    hint.hidden = !state.p2;
    const t = table(state.n);
    tableBox.replaceChildren(h('table', { class: 'gu__table gu__table--num' }, h('thead', {}, h('tr', {}, ...T.tableHead.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...t.map((r) => h('tr', { class: r.k === state.k ? 'is-now' : '' }, h('th', { scope: 'row' }, String(r.k)), h('td', {}, String(r.chain)), h('td', {}, String(r.graph)))))));
  }
  render();
}
