import { h, whole } from '../dom.js';
import { PLAY_GENAI_R } from '../../../config/play-genai-r.js';
import { CLOCK, PATTERNS, allPatterns, schedule } from '../traces/genaiAgentPatterns.js';

export const SHEET = 'genair';
const T = PLAY_GENAI_R.patterns;

/** Pick one of seven patterns and see its calls laid out on the lesson's virtual clock: how many calls, the tokens, and which calls the total waits for; the clock is yours to change. */
export function mount(body) {
  const state = { id: 'single', base: Math.round(CLOCK.base * 10), token: Math.round(CLOCK.perToken * 1000) };
  const clock = () => ({ base: state.base / 10, perToken: state.token / 1000 });

  const buttons = PATTERNS.map((p) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.id = p.id; update(); } }, T.names[p.id]));
  const slider = (label, lo, hi, get, set, show) => {
    const value = h('b', { class: 'gr__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1', 'aria-label': label, onInput: () => { set(whole(input.value, lo, hi, get())); update(); } });
    return { sync() { value.textContent = show(get()); input.value = String(get()); input.setAttribute('aria-valuetext', show(get())); }, node: h('label', { class: 'gr__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const baseSlide = slider(T.baseLabel, 0, 20, () => state.base, (v) => { state.base = v; }, (v) => `${(v / 10).toFixed(1)} s`);
  const tokenSlide = slider(T.tokenLabel, 0, 50, () => state.token, (v) => { state.token = v; }, (v) => `${(v / 1000).toFixed(3)} s`);
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.base = Math.round(CLOCK.base * 10); state.token = Math.round(CLOCK.perToken * 1000); update(); } }, T.resetClock);

  const what = h('p', { class: 'gr__hint' });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const time = h('ol', { class: 'gr__time', 'aria-label': T.timeTitle });
  const axis = h('div', { class: 'gr__axis', 'aria-hidden': 'true' });
  const legend = h('ul', { class: 'gr__legend' }, h('li', {}, h('i', { class: 'gr__sw gr__sw--crit' }), T.legendCrit), h('li', {}, h('i', { class: 'gr__sw' }), T.legendOff));
  const facts = h('div', { class: 'gr__facts' });
  const tableBox = h('div', { class: 'gr__tablewrap' });

  body.append(h('p', { class: 'gr__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.patternLabel), h('div', { class: 'lec-seg gr__segwrap', role: 'group', 'aria-label': T.patternLabel }, ...buttons))),
    what, result, h('h4', { class: 'gr__h' }, T.timeTitle), time, axis, legend, facts,
    h('div', { class: 'gr__sliders' }, baseSlide.node, tokenSlide.node), h('div', { class: 'gr__btnrow' }, reset),
    h('h4', { class: 'gr__h' }, T.tableTitle), tableBox, h('p', { class: 'gr__hint' }, T.tableNote));

  const fact = (label, value, how) => h('p', { class: 'gr__fact' }, h('span', { class: 'gr__factlabel' }, label), h('b', {}, value), h('small', {}, how));

  function update() {
    baseSlide.sync(); tokenSlide.sync();
    const c = clock();
    const all = allPatterns(c);
    const r = schedule(PATTERNS.find((p) => p.id === state.id), c);
    PATTERNS.forEach((p, i) => buttons[i].setAttribute('aria-pressed', String(p.id === state.id)));
    what.textContent = T.what[state.id];
    result.textContent = T.result(T.names[state.id], r);
    const scale = Math.max(...all.map((x) => x.seconds), 0.001); // one scale for every pattern, so bars of different patterns can be compared
    time.replaceChildren(...r.calls.map((call) => h('li', { class: 'gr__call', 'aria-label': `${T.callName(call.index + 1, call.name)}, ${call.start.toFixed(2)} to ${call.end.toFixed(2)} s${r.critical.has(call.index) ? ', on the critical path' : ''}` },
      h('span', { 'aria-hidden': 'true' }, T.callName(call.index + 1, call.name)),
      h('span', { class: 'gr__lane', 'aria-hidden': 'true' },
        h('i', { class: `gr__span${r.critical.has(call.index) ? ' gr__span--crit' : ''}`, style: `left: ${(call.start / scale * 100).toFixed(2)}%; width: ${((call.end - call.start) / scale * 100).toFixed(2)}%` }, `${(call.end - call.start).toFixed(2)}`)))));
    axis.replaceChildren(h('span', {}, '0 s'), h('span', {}, T.axis(scale / 2)), h('span', {}, T.axis(scale)));
    facts.replaceChildren(
      fact(T.calls, String(r.count), T.callsHow),
      fact(T.tin, String(r.tin), T.tinHow),
      fact(T.tout, String(r.tout), T.toutHow),
      fact(T.seconds, r.seconds.toFixed(2), T.secondsHow(r.saved > 1e-9 ? r.sequential : null)));
    tableBox.replaceChildren(h('table', { class: 'gr__table gr__table--num' },
      h('thead', {}, h('tr', {}, ...T.tableHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...all.map((x) => { const row = h('tr', { class: x.id === state.id ? 'is-now' : '' }, h('th', { scope: 'row' }, T.names[x.id]), h('td', {}, String(x.count)), h('td', {}, String(x.tin)), h('td', {}, String(x.tout)), h('td', {}, x.seconds.toFixed(2))); if (x.id === state.id) row.setAttribute('aria-current', 'true'); return row; }))));
  }
  update();
}
