import { h, whole } from '../dom.js';
import { PLAY_GENAI_AA } from '../../../config/play-genai-aa.js';
import { DEFAULTS, IDS, KS, TOKENS, budget, extremes, ratios, tokensAt } from '../traces/genaiMaShapes.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';

export const SHEET = 'genaiaa';
const T = PLAY_GENAI_AA.shapes;
const comma = (n) => n.toLocaleString('en-US');
const PERCENT = (x) => Math.round(x * 100);

/** Lesson 14: calls, levels, waiting time and success of seven orchestration shapes as the number of subtasks grows, beside Program 1's recorded prompt-token totals. */
export function mount(body) {
  const state = { k: DEFAULTS.k, seconds: DEFAULTS.seconds, p1: PERCENT(DEFAULTS.p1), p2: PERCENT(DEFAULTS.p2) };
  const slider = (key, label, min, max, show) => {
    const value = h('b', { class: 'gaa__mono' });
    const input = h('input', { type: 'range', min: String(min), max: String(max), step: '1', 'aria-label': label, onInput: () => { state[key] = whole(input.value, min, max, state[key]); refresh(); } });
    return { key, value, input, show, el: h('label', { class: 'gaa__slide' }, h('span', {}, label, ' ', value), input) };
  };
  const sliders = [slider('k', T.kLabel, 1, 32, (v) => String(v)), slider('seconds', T.secondsLabel, 1, 10, (v) => `${v} s`), slider('p1', T.p1Label, 50, 100, (v) => `${v}%`), slider('p2', T.p2Label, 50, 100, (v) => `${v}%`)];
  const reset = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { Object.assign(state, { k: DEFAULTS.k, seconds: DEFAULTS.seconds, p1: PERCENT(DEFAULTS.p1), p2: PERCENT(DEFAULTS.p2) }); refresh(); } }, T.resetLabel);
  const status = h('p', { class: 'gaa__verdict', role: 'status', 'aria-live': 'polite' });
  const countsBody = h('tbody', {});
  const budgetHead = h('tr', {});
  const budgetBody = h('tbody', {});

  function refresh() {
    for (const s of sliders) {
      s.input.value = String(state[s.key]);
      s.value.textContent = s.show(state[s.key]);
      s.input.setAttribute('aria-valuetext', s.show(state[s.key]));
    }
    const opts = { seconds: state.seconds, p1: state.p1 / 100, p2: state.p2 / 100 };
    const rows = IDS.map((id) => ({ id, ...budget(id, state.k, opts) }));
    const e = extremes(state.k);
    status.textContent = T.caption(state.k, e.lo, e.fewest.map((id) => T.names[id]), e.hi, e.most.map((id) => T.names[id]));
    countsBody.replaceChildren(...rows.map((r) => {
      const tokens = tokensAt(r.id, state.k);
      return h('tr', {}, h('th', { scope: 'row' }, T.names[r.id]), h('td', {}, String(r.calls)), h('td', { class: r.levels === e.lo ? 'is-win' : '' }, String(r.levels)), h('td', {}, tokens == null ? T.noTokens : comma(tokens)));
    }));
    budgetHead.replaceChildren(...T.budgetHead(`${state.p1}%`, `${state.p2}%`).map((t) => h('th', { scope: 'col' }, t)));
    budgetBody.replaceChildren(...rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, T.names[r.id]), h('td', {}, pyFixed(r.seconds, 1)), h('td', {}, pyFixed(r.ok1, 3)), h('td', {}, pyFixed(r.ok2, 3)), h('td', {}, pyFixed(r.needed, 4)))));
    growthRows.forEach((row) => row.cells.forEach((cell, i) => cell.classList.toggle('is-me', KS[i] === state.k)));
  }

  const growthRows = IDS.map((id) => {
    const r = ratios(id);
    const cells = TOKENS[id].map((t, i) => h('td', {}, comma(t), i > 0 ? h('small', { class: 'gaa__ratio' }, T.ratio(pyFixed(r[i - 1], 2))) : null));
    return { el: h('tr', {}, h('th', { scope: 'row' }, T.names[id]), ...cells), cells };
  });

  body.append(h('p', { class: 'gaa__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gaa__sliders' }, ...sliders.map((s) => s.el)), h('div', { class: 'gaa__btnrow' }, reset), status,
    h('h4', { class: 'gaa__h' }, T.countsTitle),
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table gaa__table--names' }, h('thead', {}, h('tr', {}, ...T.countsHead.map((t) => h('th', { scope: 'col' }, t)))), countsBody)),
    h('p', { class: 'gaa__hint' }, T.tokensNote(KS)),
    h('h4', { class: 'gaa__h' }, T.budgetTitle),
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table gaa__table--names' }, h('thead', {}, budgetHead), budgetBody)),
    h('p', { class: 'gaa__hint' }, T.budgetNote),
    h('h4', { class: 'gaa__h' }, T.growthTitle),
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table' }, h('thead', {}, h('tr', {}, ...T.growthHead.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...growthRows.map((r) => r.el)))),
    h('p', { class: 'gaa__hint' }, T.growthNote));
  refresh();
}
