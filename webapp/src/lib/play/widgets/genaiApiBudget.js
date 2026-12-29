import { h, whole } from '../dom.js';
import { PLAY_GENAI_V } from '../../../config/play-genai-v.js';
import { EFFORTS, LESSON_ROWS, TASKS, VISIBLE, need, plan, smallestLimit } from '../traces/genaiApiBudget.js';

export const SHEET = 'genaiv';
const T = PLAY_GENAI_V.budget;
const num = (x) => x.toLocaleString('en-US');
const MIN = 10;
const MAX = 10000;

/** Section 4.1 of lesson 05 with three controls: the effort, the task and the output limit; the hidden tokens come out of the limit before the first visible word. */
export function mount(body) {
  const state = { effort: 'medium', task: 'easy', limit: 2000 };
  const seg = (label, names, words, key) => {
    const buttons = names.map((n) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state[key] = n; render(); } }, words[n]));
    return { buttons, names, key, node: h('div', { class: 'lec-field' }, h('span', {}, label), h('div', { class: 'lec-seg gv__segwrap', role: 'group', 'aria-label': label }, ...buttons)) };
  };
  const effort = seg(T.effortLabel, EFFORTS, T.efforts, 'effort');
  const task = seg(T.taskLabel, TASKS, T.tasks, 'task');
  const value = h('b', { class: 'gv__mono' });
  const input = h('input', { type: 'range', min: String(MIN), max: String(MAX), step: '10', 'aria-label': T.limitLabel, onInput: () => { state.limit = whole(input.value, MIN, MAX, state.limit); render(); } });
  const result = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });
  const bar = h('div', { class: 'gv__bar' });
  const legend = h('p', { class: 'gv__hint' });
  const facts = h('div', { class: 'gv__facts' });
  const seen = new Set();
  const rows = LESSON_ROWS.filter((r) => { const k = `${r.effort}|${r.task}|${r.limit}`; return seen.has(k) ? false : (seen.add(k), true); }).map((r) => { // the lesson prints two calls twice
    const set = h('button', { type: 'button', class: 'ui-btn ui-btn--sm gv__try', onClick: () => { Object.assign(state, r); render(); } }, T.row(r));
    const p = plan(r.effort, r.task, r.limit);
    const tr = h('tr', {}, h('th', { scope: 'row' }, set), h('td', {}, T.tags[p.tag]), h('td', {}, num(p.billed)), h('td', {}, num(p.hidden)), h('td', {}, String(p.visible)));
    return { r, tr };
  });
  const tbody = h('tbody', {}, ...rows.map((x) => x.tr));
  const table = h('div', { class: 'gv__tablewrap' }, h('table', { class: 'gv__table' }, h('thead', {}, h('tr', {}, ...T.rowsHead.map((t) => h('th', { scope: 'col' }, t)))), tbody));

  body.append(h('p', { class: 'gv__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'lec-controls' }, effort.node, task.node),
    h('label', { class: 'gv__slide' }, h('span', {}, T.limitLabel, ' ', value), input), result,
    h('h4', { class: 'gv__h' }, T.barTitle), bar, legend, facts,
    h('h4', { class: 'gv__h' }, T.rowsTitle), table, h('p', { class: 'gv__hint' }, T.note));

  function render() {
    for (const s of [effort, task]) s.buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(s.names[i] === state[s.key])));
    value.textContent = T.limitValue(state.limit);
    input.value = String(state.limit);
    input.setAttribute('aria-valuetext', T.limitValue(state.limit));
    const p = plan(state.effort, state.task, state.limit);
    result.textContent = T.caption(state.effort, state.task, state.limit, p);
    const total = p.needed + VISIBLE;
    const scale = Math.max(state.limit, total);
    const pct = (n) => `${((n / scale) * 100).toFixed(3)}%`;
    const short = Math.max(0, total - p.hidden - p.visible);
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', T.barLabel(p, state.limit));
    bar.replaceChildren(h('i', { class: 'gv__seg gv__seg--hidden', style: `width: ${pct(p.hidden)}` }), h('i', { class: 'gv__seg gv__seg--visible', style: `width: ${pct(p.visible)}` }),
      h('i', { class: 'gv__seg gv__seg--short', style: `width: ${pct(short)}` }), h('i', { class: 'gv__limit', style: `left: ${pct(state.limit)}` }));
    legend.textContent = `${T.legend.hidden}; ${T.legend.visible}; ${T.legend.short}; ${T.legend.limit}.`;
    const fact = (label, v, how) => h('p', { class: 'gv__fact' }, h('span', { class: 'gv__factlabel' }, label), h('b', {}, v), h('small', {}, how));
    facts.replaceChildren(fact(T.billed, num(p.billed), T.billedHow(p, state.limit)), fact(T.needed, num(p.needed), T.neededHow(state.effort, state.task)),
      fact(T.visible, String(p.visible), T.visibleHow), fact(T.finish, p.finish, T.finishHow(p)), fact(T.smallest, num(smallestLimit(state.effort, state.task)), T.smallestHow(need(state.effort, state.task))));
    rows.forEach((x) => x.tr.classList.toggle('is-now', x.r.effort === state.effort && x.r.task === state.task && x.r.limit === state.limit));
  }
  render();
}
