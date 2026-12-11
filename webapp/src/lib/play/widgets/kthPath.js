import { h } from '../dom.js';
import { PLAY_RECURSION } from '../../../config/play-recursion.js';
import { numberControls, markPresets } from '../controls.js';
import { createStepper } from '../stepper.js';
import { kthTrace, symbolRows } from '../traces/recursion.js';

export const SHEET = 'recursion';
const T = PLAY_RECURSION.kth;
const ROWS = [2, 3, 4, 5];

/** The kth symbol of a row of the grammar 0 -> 01, 1 -> 10, found by asking the place above, up to row 1, and answering back down (lecture 23). */
export function mount(body) {
  let n = 4;
  let k = 6;
  let run = kthTrace(n, k);
  let cells = [];
  let controls = null;
  let callsEl = null;
  let answerEl = null;
  const last = () => 2 ** (n - 1);
  const presets = () => [...new Set([1, Math.max(2, Math.round(last() * 0.7)), last()])];

  const rowButtons = ROWS.map((r) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { n = r; k = Math.min(k, last()); change(true); } }, String(r)));
  const kHolder = h('div', { class: 'rs__k' });
  body.replaceChildren(
    h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.rows), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.rows }, ...rowButtons))),
    kHolder);

  function drawControls() {
    controls = numberControls(T.k, last(), 1, k, presets(), T.tryK, (next) => { k = next; change(false); });
    markPresets(controls, presets(), k);
    kHolder.replaceChildren(controls.el);
    rowButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(ROWS[i] === n)));
  }

  function build(stage) {
    const rows = symbolRows(n);
    cells = rows.map((text) => [...text].map((symbol) => h('span', { class: 'rs__sym', 'data-symbol': symbol }, symbol)));
    callsEl = h('b', { class: 'ar__n' });
    answerEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'rs' },
      h('div', { class: 'rs__rows' }, ...cells.map((row, r) => h('div', { class: 'rs__row' }, h('small', { class: 'rs__rowname' }, T.rowLabel(r + 1)), h('span', { class: 'rs__syms' }, ...row)))),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.calls), callsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.answer), answerEl))));
  }

  const stepper = createStepper(body, {
    label: 'The kth symbol of a row, found from its parents', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(s) {
      const step = run.steps[s];
      const knownAt = new Map(step.known.map((c) => [`${c.row}:${c.place}`, c.symbol]));
      const current = step.kind === 'start' ? null : `${step.row}:${step.place}`;
      const asked = new Set(step.asked.map((c) => `${c.row}:${c.place}`));
      cells.forEach((row, r) => row.forEach((el, p) => {
        const id = `${r + 1}:${p + 1}`;
        const on = asked.has(id);
        el.className = `rs__sym${on ? ' is-path' : ''}${id === current ? ' is-now' : ''}${knownAt.has(id) ? ' is-known' : ''}`;
        // a place on the way is a question until its answer has come back; the others are only there to check against
        el.textContent = on && !knownAt.has(id) ? T.unknown : el.dataset.symbol;
      }));
      callsEl.textContent = String(Math.min(step.asked.length, run.calls));
      const final = step.kind === 'answer' && step.row === run.n;
      answerEl.textContent = final ? String(step.symbol) : T.notYet;
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(run.n, run.k);
      if (step.kind === 'ask') return T.ask(step);
      if (step.kind === 'base') return T.base(step);
      return step.row === run.n ? T.done(step, run) : T.answer(step);
    }
  });

  // the number box is made again only when the number of rows changes: making it while the reader types would take the cursor away
  function change(newRows) {
    run = kthTrace(n, k);
    if (newRows) drawControls();
    else markPresets(controls, presets(), k);
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  drawControls();
  return () => stepper.stop();
}
