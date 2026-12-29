import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_Y } from '../../../config/play-genai-y.js';
import { CHUNKS, DEFAULT_BUDGET, PROGRAM2, WRAPPER, hasDraft, pack, program2Totals } from '../traces/genaiRagBudget.js';

export const SHEET = 'genaiy';
const T = PLAY_GENAI_Y.budget;

/** Program 1 of lesson 10: ten ranked chunks packed into a token budget by a loop that stops at the first misfit or one that skips it, with the status filter that drops the draft. */
export function mount(body) {
  const state = { budget: DEFAULT_BUDGET, policy: 'skip', drop: false };
  const result = () => pack(state.budget, state.policy, state.drop);

  const value = h('b', { class: 'gy__mono' });
  const range = h('input', { type: 'range', min: '0', max: '320', step: '1', 'aria-label': T.budgetLabel, onInput: () => { state.budget = whole(range.value, 0, 320, state.budget); refresh(); } });
  const policyButtons = Object.keys(T.policies).map((id) => ({ id, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.policy = id; refresh(); } }, T.policies[id]) }));
  const dropBtn = h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.drop = !state.drop; refresh(); } }, T.draftLabel);

  const rows = CHUNKS.map(() => {
    const cells = { rank: h('th', { scope: 'row' }), chunk: h('td', { class: 'gy__left' }), cost: h('td', {}), what: h('td', { class: 'gy__left' }), used: h('td', {}) };
    return { el: h('tr', {}, cells.rank, cells.chunk, cells.cost, cells.what, cells.used), cells };
  });
  const usedFact = h('p', { class: 'gy__fact' });
  let at = 0;

  function paint(i) {
    at = i;
    const r = result();
    r.steps.forEach((s, k) => {
      const reached = k + 1 <= i;
      const row = rows[k];
      row.el.className = `${reached ? '' : 'is-later'}${k + 1 === i ? ' is-now' : ''}`.trim();
      row.cells.rank.textContent = String(s.rank);
      row.cells.chunk.replaceChildren(s.id, h('small', {}, s.text + (s.text.length >= 70 ? '...' : '')));
      row.cells.cost.replaceChildren(T.cost(s.tokens, WRAPPER), h('small', {}, T.costNote(s.tokens, WRAPPER)));
      row.cells.what.textContent = reached ? T.decisions[s.decision] : T.notYet;
      row.cells.what.className = `gy__left${reached ? ` gy__do gy__do--${s.decision}` : ''}`;
      row.cells.used.textContent = reached ? String(s.usedAfter) : '';
    });
    const used = i > 0 ? r.steps[i - 1].usedAfter : 0;
    const kept = r.steps.slice(0, i).filter((s) => s.decision === 'keep').length;
    usedFact.replaceChildren(h('span', { class: 'gy__factlabel' }, T.usedFact), h('b', {}, T.usedHow(used, state.budget)),
      h('span', { class: 'gy__meter', 'aria-hidden': 'true' }, h('span', { style: `width:${state.budget ? Math.min(100, (100 * used) / state.budget).toFixed(1) : 0}%` })),
      h('small', {}, `${T.keptFact}: ${kept}`));
  }

  function refresh() {
    value.textContent = String(state.budget);
    range.value = String(state.budget);
    range.setAttribute('aria-valuetext', `${state.budget} tokens`);
    policyButtons.forEach((p) => p.el.setAttribute('aria-pressed', String(p.id === state.policy)));
    dropBtn.setAttribute('aria-pressed', String(state.drop));
    stepper.go(at);
  }

  body.append(h('p', { class: 'gy__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('label', { class: 'gy__slide' }, h('span', {}, T.budgetLabel, ' ', value), range),
    h('div', { class: 'gy__btnrow', role: 'group', 'aria-label': T.policyLabel }, h('span', { class: 'gy__hint' }, T.policyLabel), ...policyButtons.map((p) => p.el), dropBtn));

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: CHUNKS.length + 1,
    build(stage) {
      stage.replaceChildren(h('h4', { class: 'gy__h' }, T.stageTitle(WRAPPER)),
        h('div', { class: 'gy__tablewrap' }, h('table', { class: 'gy__table gy__table--grid' }, h('thead', {}, h('tr', {}, ...T.head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows.map((r) => r.el)))), usedFact);
    },
    render(i) { paint(i); },
    caption(i) {
      const r = result();
      if (i === 0) return T.start(state.budget);
      const s = r.steps[i - 1];
      return T.step[s.decision](s, state.budget, i === CHUNKS.length) + (i === CHUNKS.length ? T.done(r, state.budget, hasDraft(r)) : '');
    }
  });
  refresh();

  const t = program2Totals();
  body.append(h('p', { class: 'gy__hint' }, T.note), h('h4', { class: 'gy__h' }, T.p2Title),
    h('div', { class: 'gy__tablewrap' }, h('table', { class: 'gy__table' }, h('thead', {}, h('tr', {}, ...T.p2Head.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...PROGRAM2.log.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.id), h('td', { class: 'gy__left' }, T.p2Do[r.decision], T.p2Why(r, t.left) ? h('small', {}, T.p2Why(r, t.left)) : null), h('td', {}, r.decision === 'keep' ? String(r.cost) : '')))))),
    h('p', { class: 'gy__hint' }, T.p2Total(t, PROGRAM2.promptTokens)));
}
