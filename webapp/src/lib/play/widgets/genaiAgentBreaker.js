import { h, whole } from '../dom.js';
import { PLAY_GENAI_Q } from '../../../config/play-genai-q.js';
import { DEFAULTS, outage, simulate } from '../traces/genaiAgentBreaker.js';

export const SHEET = 'genaiq';
const T = PLAY_GENAI_Q.breaker;
const PRESETS = { run: { limit: 3, cooldown: 30, failures: 4 }, lab: { limit: 2, cooldown: 10, failures: 4 } };
const fmt = (n) => n.toLocaleString('en-US');

/** The lesson's circuit breaker on a fake clock: slide the failure limit, the cooldown and how long the service stays down, and read which of the 12 calls reach it. */
export function mount(body) {
  const state = { ...PRESETS.run };
  const slider = (label, lo, hi, step, key, unit) => {
    const value = h('b', { class: 'gq__mono' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: String(step), 'aria-label': label, onInput: () => { state[key] = whole(input.value, lo, hi, state[key]); render(); } });
    return { show() { value.textContent = String(state[key]); input.value = String(state[key]); input.setAttribute('aria-valuetext', `${state[key]} ${unit}`); }, node: h('label', { class: 'gq__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const limit = slider(T.limit, 1, 6, 1, 'limit', 'failures');
  const cooldown = slider(T.cooldown, 5, 60, 5, 'cooldown', 'seconds');
  const failures = slider(T.failures, 0, 12, 1, 'failures', 'calls');
  const presetButtons = Object.keys(PRESETS).map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, PRESETS[k]); render(); } }, T.presetNames[k]));
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const facts = h('div', { class: 'gq__facts' });
  const tbody = h('tbody');
  const table = h('div', { class: 'gq__tablewrap' }, h('table', { class: 'gq__table gq__table--num' }, h('caption', { class: 'gq__cap' }, T.timeline), h('thead', {}, h('tr', {}, ...T.head.map((t) => h('th', { scope: 'col' }, t)))), tbody));
  const outageBox = h('div', { class: 'gq__facts' });

  body.append(h('p', { class: 'gq__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-field' }, h('span', {}, T.presets), h('div', { class: 'lec-seg gq__segwrap', role: 'group', 'aria-label': T.presets }, ...presetButtons)),
    h('div', { class: 'gq__sliders' }, limit.node, cooldown.node, failures.node),
    result, table, facts, h('h4', { class: 'gq__h' }, T.noteTitle), h('p', { class: 'gq__hint' }, T.note),
    h('h4', { class: 'gq__h' }, T.outageTitle), outageBox, h('p', { class: 'gq__hint' }, T.outageHow));

  const fact = (label, value, how) => h('p', { class: 'gq__fact' }, h('span', { class: 'gq__factlabel' }, label), h('b', {}, value), h('small', {}, how));

  function render() {
    limit.show(); cooldown.show(); failures.show();
    presetButtons.forEach((b, i) => { const p = Object.values(PRESETS)[i]; b.setAttribute('aria-pressed', String(p.limit === state.limit && p.cooldown === state.cooldown && p.failures === state.failures)); });
    const r = simulate(state);
    result.textContent = T.result(r);
    tbody.replaceChildren(...r.rows.map((x) => {
      const what = x.outcome === 'refused' ? T.outcome.refused : T.outcome[x.outcome](x.probe);
      const st = T.states[x.state];
      return h('tr', { class: `gq__row gq__row--${x.outcome}`, 'aria-label': T.rowLabel(x, what, st) }, h('th', { scope: 'row' }, String(x.call)), h('td', {}, x.t.toFixed(1)), h('td', { class: 'gq__what' }, what), h('td', { class: `gq__state gq__state--${x.state === 'HALF_OPEN' ? 'half' : x.state.toLowerCase()}` }, st));
    }));
    facts.replaceChildren(fact(T.reached, String(r.reached), T.reachedHow(r.reached, DEFAULTS.calls)), fact(T.refused, String(r.refused), T.refusedHow), fact(T.waited, `${r.waited.toFixed(1)} s`, T.waitedHow(r.waited / DEFAULTS.timeout)));
    const o = outage({ limit: state.limit });
    outageBox.replaceChildren(fact(T.outageWithout, fmt(o.without), T.outageWithoutHow), fact(T.outageWith, fmt(o.paid), T.outageWithHow(state.limit)), fact(T.outageSaved, fmt(o.saved), T.outageSavedHow(fmt(o.refusedTurns))));
  }
  render();
}
