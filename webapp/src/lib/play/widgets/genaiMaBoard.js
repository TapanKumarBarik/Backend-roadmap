import { h, whole } from '../dom.js';
import { createStepper } from '../stepper.js';
import { PLAY_GENAI_AA } from '../../../config/play-genai-aa.js';
import { LAB1, PROGRAM1, PROGRAM2, THINK_TOKENS, interleave, program2Facts, wasted } from '../traces/genaiMaBoard.js';
import { pyFixed } from '../traces/genaiPromptFormat.js';

export const SHEET = 'genaiaa';
const T = PLAY_GENAI_AA.board;
const COLUMNS = ['fraud_flag', 'refund_status', 'version'];
const comma = (n) => n.toLocaleString('en-US');

/** Lesson 08: the lost flag of the worked example under the three write rules of Program 1, then the lesson's recorded thread runs and what a retry costs in tokens. */
export function mount(body) {
  const state = { rule: 'blind', first: 'fraud', think: THINK_TOKENS };
  const run = () => interleave(state.rule, state.first);

  const ruleButtons = Object.keys(T.rules).map((id) => ({ id, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.rule = id; refresh(true); } }, T.rules[id]) }));
  const orderButtons = Object.keys(T.order).map((id) => ({ id, el: h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { state.first = id; refresh(false); } }, T.order[id]) }));

  const rows = ['board', 'fraud', 'billing'].map((id) => {
    const cells = COLUMNS.map(() => h('td', {}));
    return { id, cells, el: h('tr', {}, h('th', { scope: 'row' }, T.rows[id]), ...cells) };
  });

  function paint(i) {
    const r = run();
    const s = r.steps[i];
    const before = i > 0 ? r.steps[i - 1] : null;
    rows.forEach((row) => {
      const cur = row.id === 'board' ? s.board : s.held[row.id];
      const prev = before ? (row.id === 'board' ? before.board : before.held[row.id]) : null;
      row.cells.forEach((cell, c) => {
        const key = COLUMNS[c];
        const value = cur ? cur[key] : null;
        const changed = cur && prev && prev[key] !== value;
        cell.className = changed ? 'is-changed' : '';
        cell.replaceChildren(...[cur ? (key === 'version' ? String(value) : T.values[key][String(value)]) : T.none, changed ? h('small', {}, T.changed) : null].filter(Boolean));
      });
    });
  }

  function caption(i) {
    const r = run();
    const s = r.steps[i];
    if (s.event === 'start') return T.start;
    if (s.event === 'read') return T.read;
    const w = T.who[s.who];
    const other = T.who[s.who === 'fraud' ? 'billing' : 'fraud'];
    let text;
    if (s.event === 'refused') text = T.refused(w, s.staleVersion, s.board.version);
    else if (s.event === 'reread') text = T.reread(w);
    else text = T.write[state.rule](w, other, s.board.version, i === 2, T.field[s.who]);
    if (i === r.steps.length - 1) {
      text += r.lost.length ? T.lostOne(r.lost[0], r.lost[0] === 'fraud_flag' ? 'false' : 'pending') : T.keptBoth(r.final.version);
    }
    return text;
  }

  body.append(h('p', { class: 'gaa__toy' }, h('b', {}, 'Toy. '), T.toy),
    h('div', { class: 'gaa__btnrow', role: 'group', 'aria-label': T.ruleLabel }, h('span', { class: 'gaa__hint' }, T.ruleLabel), ...ruleButtons.map((b) => b.el)),
    h('div', { class: 'gaa__btnrow', role: 'group', 'aria-label': T.orderLabel }, h('span', { class: 'gaa__hint' }, T.orderLabel), ...orderButtons.map((b) => b.el)));

  const stepper = createStepper(body, {
    label: T.label, unit: T.unit, count: run().steps.length,
    build(stage) {
      stage.replaceChildren(h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table gaa__table--grid' }, h('thead', {}, h('tr', {}, ...T.head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows.map((r) => r.el)))));
    },
    render(i) { paint(i); },
    caption
  });

  function refresh(newRule) {
    ruleButtons.forEach((b) => b.el.setAttribute('aria-pressed', String(b.id === state.rule)));
    orderButtons.forEach((b) => b.el.setAttribute('aria-pressed', String(b.id === state.first)));
    if (newRule) stepper.setCount(run().steps.length, 0);
    else stepper.go(run().steps.length - 1);
  }
  refresh(true);

  // the lesson's own recorded runs
  const t = PROGRAM1.trials;
  body.append(h('h4', { class: 'gaa__h' }, T.recordedTitle),
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table' }, h('thead', {}, h('tr', {}, ...T.p1Head.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...PROGRAM1.rows.map((r) => h('tr', {}, h('th', { scope: 'row', class: 'gaa__nowrap' }, T.p1Rule[r.rule]), h('td', {}, T.p1Cell(r.fraudLost, t)), h('td', {}, T.p1Cell(r.refundLost, t)), h('td', {}, String(r.both))))))),
    h('p', { class: 'gaa__hint' }, T.recordedNote),
    h('h4', { class: 'gaa__h' }, T.p2Title),
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table' }, h('thead', {}, h('tr', {}, ...T.p2Head.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, ...PROGRAM2.rows.map((r) => { const f = program2Facts(r); return h('tr', {}, h('th', { scope: 'row', class: 'gaa__nowrap' }, T.p2Mode[r.mode]), h('td', {}, String(r.K)), h('td', {}, comma(f.expected)), h('td', {}, comma(r.final)), h('td', {}, String(f.lost)), h('td', {}, String(r.attempts)), h('td', {}, pyFixed(f.perCommit, 2))); })))),
    h('p', { class: 'gaa__hint' }, T.p2Note));

  const think = h('input', { type: 'range', min: '100', max: '4000', step: '100', value: String(state.think), 'aria-label': T.thinkLabel, onInput: () => { state.think = whole(think.value, 100, 4000, state.think); paintLab(); } });
  const thinkValue = h('b', { class: 'gaa__mono' });
  const labBody = h('tbody', {});
  function paintLab() {
    thinkValue.textContent = comma(state.think);
    think.setAttribute('aria-valuetext', `${state.think} tokens`);
    labBody.replaceChildren(...LAB1.rows.map((r) => { const w = wasted(r, state.think); return h('tr', {}, h('th', { scope: 'row' }, T.labDesign[r.design]), h('td', {}, String(r.K)), h('td', {}, String(w.needed)), h('td', {}, String(r.attempts)), h('td', {}, String(w.steps)), h('td', {}, comma(w.tokens))); }));
  }
  paintLab();
  body.append(h('h4', { class: 'gaa__h' }, T.labTitle), h('label', { class: 'gaa__slide' }, h('span', {}, T.thinkLabel, ' ', thinkValue), think),
    h('div', { class: 'gaa__tablewrap' }, h('table', { class: 'gaa__table' }, h('thead', {}, h('tr', {}, ...T.labHead.map((x) => h('th', { scope: 'col' }, x)))), labBody)),
    h('p', { class: 'gaa__hint' }, T.labNote));
}
