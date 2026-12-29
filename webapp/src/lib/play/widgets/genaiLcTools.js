import { h } from '../dom.js';
import { PLAY_GENAI_T } from '../../../config/play-genai-t.js';
import { ARTIFACT_RUNS, CASES, HANDLERS, USERS, runCase, pyRepr } from '../traces/genaiLcTools.js';

export const SHEET = 'genait';
const T = PLAY_GENAI_T.tools;
const num = (x) => x.toLocaleString('en-US');

/** Program 2's seven calls through the real tool node (a table you can choose from), who the runtime holds, what a raising tool does under the three handlers of Program 3, and the lab's artifact table. */
export function mount(body) {
  const state = { id: 1, user: USERS[0], handler: HANDLERS[0] };

  const userSelect = h('select', { class: 'lec-input gt__select', 'aria-label': T.userLabel, onChange: () => { state.user = userSelect.value; render(); } }, ...USERS.map((u) => h('option', { value: u }, u)));
  const handlerSelect = h('select', { class: 'lec-input gt__select', 'aria-label': T.handlerLabel, onChange: () => { state.handler = handlerSelect.value; render(); } }, ...HANDLERS.map((k) => h('option', { value: k }, T.handlers[k])));
  const tbody = h('tbody', {});
  const detail = h('div', { class: 'gt__detail', role: 'status', 'aria-atomic': 'true' });

  body.append(h('p', { class: 'gt__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gt__fields' }, h('label', { class: 'gt__field' }, h('span', {}, T.userLabel), userSelect), h('label', { class: 'gt__field' }, h('span', {}, T.handlerLabel), handlerSelect)),
    h('div', { class: 'gt__tablewrap' }, h('table', { class: 'gt__table gt__table--grid', 'aria-label': T.tableLabel }, h('thead', {}, h('tr', {}, ...T.head.map((t) => h('th', { scope: 'col' }, t)))), tbody)),
    detail,
    h('h4', { class: 'gt__h' }, T.gridTitle), h('p', { class: 'gt__hint' }, T.gridToy),
    h('div', { class: 'gt__tablewrap' }, h('table', { class: 'gt__table gt__table--num' }, h('thead', {}, h('tr', {}, ...T.gridHead.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, ...ARTIFACT_RUNS.map((r) => h('tr', {}, h('th', { scope: 'row' }, String(r.rows)),
        h('td', {}, h('span', { class: 'gt__bar gt__bar--inline', style: `width: ${Math.max(2, (r.inline / ARTIFACT_RUNS[2].inline) * 100)}%` }), h('b', {}, num(r.inline))),
        h('td', {}, h('span', { class: 'gt__bar gt__bar--art', style: `width: ${Math.max(2, (r.artifact / ARTIFACT_RUNS[2].inline) * 100)}%` }), h('b', {}, num(r.artifact)))))))),
    h('p', { class: 'gt__hint' }, T.gridNote));

  /** One line for the table: what the run does with the call. */
  const verdict = (r) => (r.outcome === 'raised' ? T.ends : r.next ? T.goesAfter : T.goes);

  function render() {
    userSelect.value = state.user;
    handlerSelect.value = state.handler;
    tbody.replaceChildren(...CASES.map((c) => {
      const r = runCase(c.id, state);
      const on = c.id === state.id;
      return h('tr', { class: on ? 'is-now' : '' },
        h('th', { scope: 'row' }, h('button', { type: 'button', class: 'gt__pick', 'aria-pressed': String(on), 'aria-label': `${c.id}. ${T.cases[c.key]}`, onClick: () => { state.id = c.id; render(); } }, `${c.id}`)),
        h('td', {}, h('span', { class: 'gt__what' }, T.cases[c.key]), h('code', { class: 'gt__call' }, `${c.tool}${pyRepr(c.args)}`)),
        h('td', { class: r.outcome === 'raised' ? 'is-bad' : '' }, r.outcome === 'raised' ? T.raised(r.error) : `${r.status}`, h('small', {}, verdict(r))));
    }));
    const c = CASES.find((x) => x.id === state.id);
    const r = runCase(c.id, state);
    detail.replaceChildren(h('h4', { class: 'gt__h' }, T.detailTitle(c.id, T.cases[c.key])), h('p', { class: 'gt__hint' }, T.why[c.key]),
      h('p', { class: 'gt__label' }, T.wrote), h('pre', { class: 'gt__code' }, `${c.tool}(${JSON.stringify(c.args)})`),
      h('p', { class: 'gt__label' }, T.shown), h('pre', { class: 'gt__code' }, c.schema), h('p', { class: 'gt__hint' }, T.shownNote),
      h('p', { class: 'gt__label' }, T.result),
      h('pre', { class: `gt__code gt__code--${r.outcome === 'raised' ? 'bad' : r.status}` }, r.outcome === 'raised' ? T.raised(r.error) : `${T.status(r.status)}\n${r.content}`),
      h('p', { class: 'gt__verdict' }, r.outcome === 'raised' ? T.ends : verdict(r)), r.outcome === 'message' ? h('p', { class: 'gt__hint' }, T.from[r.from]) : null);
  }
  render();
}
