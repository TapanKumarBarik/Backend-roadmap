import { h, whole } from '../dom.js';
import { PLAY_GENAI_AA } from '../../../config/play-genai-aa.js';
import { LESSON_ROWS, STRATEGIES, plan, treeCalls } from '../traces/genaiMaSpawn.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';

export const SHEET = 'genaiaa';
const T = PLAY_GENAI_AA.spawn;
const comma = (n) => n.toLocaleString('en-US');
const DEFAULT = { b: 4, d: 4, maxCalls: 30, maxDepth: 0, strategy: 'refuse' };

/** Lesson 15: a planner that splits its task into b parts down to depth d, paid from a ledger, with the lesson's three ways of handling a refusal. */
export function mount(body) {
  const state = { ...DEFAULT };
  const slider = (key, label, min, max, show) => {
    const value = h('b', { class: 'gaa__mono' });
    const input = h('input', { type: 'range', min: String(min), max: String(max), step: '1', 'aria-label': label, onInput: () => { state[key] = whole(input.value, min, max, state[key]); refresh(); } });
    return { key, value, input, show, el: h('label', { class: 'gaa__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sliders = [slider('b', T.bLabel, 2, 6, String), slider('d', T.dLabel, 1, 10, String), slider('maxCalls', T.callsLabel, 0, 400, (v) => (v ? String(v) : T.none)), slider('maxDepth', T.depthLabel, 0, 10, (v) => (v ? String(v) : T.none))];
  const buttons = STRATEGIES.map((id) => ({ id, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.strategy = id; refresh(); } }, T.strategies[id]) }));
  const status = h('p', { class: 'gaa__verdict', role: 'status', 'aria-live': 'polite' });
  const facts = h('div', { class: 'gaa__facts' });
  const shareNote = h('p', { class: 'gaa__hint' }, T.shareNote);
  const rowsBody = h('tbody', {});

  const fact = (label, value, small) => h('p', { class: 'gaa__fact' }, h('span', { class: 'gaa__factlabel' }, label), h('b', {}, value), small ? h('small', {}, small) : null);

  function refresh() {
    for (const s of sliders) {
      s.input.value = String(state[s.key]);
      s.value.textContent = s.show(state[s.key]);
      s.input.setAttribute('aria-valuetext', s.show(state[s.key]));
    }
    sliders[3].input.disabled = state.strategy === 'share';
    buttons.forEach((x) => x.el.setAttribute('aria-pressed', String(x.id === state.strategy)));
    shareNote.hidden = state.strategy !== 'share';
    const base = plan(state);
    const r = { ...base, b: state.b, d: state.d, pct: pyFixed(100 * base.coverage, 1) };
    const limits = T.limitsText(state.maxCalls, state.maxDepth, state.strategy);
    status.textContent = limits
      ? T.status(r, limits) + (r.leaves === 0 ? T.leavesZero : r.coverage < 1 ? T.leavesSome : T.leavesAll)
      : T.statusNone(state.b, state.d, comma(treeCalls(state.b, state.d)));
    facts.replaceChildren(fact(T.factCalls, comma(r.calls)), fact(T.factLeaves, `${comma(r.leaves)} of ${comma(r.wanted)}`), fact(T.factRefused, comma(r.refused)), fact(T.factCoverage, `${pyFixed(r.coverage, 3)}`, `${r.pct}%`),
      fact(T.byDepth, r.byDepth.map((n, i) => `${i}: ${comma(n)}`).join('  ')));
    rowsBody.replaceChildren(...LESSON_ROWS.map((row) => {
      const p = plan({ strategy: 'refuse', ...row.set });
      const same = row.set.b === state.b && row.set.d === state.d && (row.set.maxCalls || 0) === state.maxCalls && (row.set.maxDepth || 0) === state.maxDepth && (row.set.strategy || 'refuse') === state.strategy;
      const load = h('button', { type: 'button', class: 'ui-btn ui-btn--sm gaa__rowbtn', 'aria-pressed': String(same), onClick: () => { Object.assign(state, { b: row.set.b, d: row.set.d, maxCalls: row.set.maxCalls || 0, maxDepth: row.set.maxDepth || 0, strategy: row.set.strategy || 'refuse' }); refresh(); } }, `${row.label}, b = ${row.set.b}, d = ${row.set.d}`);
      return h('tr', { class: same ? 'is-now' : '' }, h('th', { scope: 'row', class: 'gaa__rowth' }, load), h('td', {}, comma(p.calls)), h('td', {}, comma(p.leaves)), h('td', {}, comma(p.refused)), h('td', {}, pyFixed(p.coverage, 3)));
    }));
  }

  body.append(h('p', { class: 'gaa__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gaa__sliders' }, ...sliders.map((s) => s.el)),
    h('div', { class: 'gaa__btnrow', role: 'group', 'aria-label': T.strategyLabel }, h('span', { class: 'gaa__hint' }, T.strategyLabel), ...buttons.map((x) => x.el)), shareNote,
    h('h4', { class: 'gaa__h' }, T.factsTitle), status, facts,
    h('h4', { class: 'gaa__h' }, T.rowsTitle),
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table' }, h('thead', {}, h('tr', {}, ...T.rowsHead.map((t) => h('th', { scope: 'col' }, t)))), rowsBody)),
    h('p', { class: 'gaa__hint' }, T.rowsNote));
  refresh();
}
