import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { mergeCountRun } from '../traces/sorting.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.mergeCount;

/** The merge of two sorted runs with one more number: the pairs (x in A, y in B) with x > y, counted a run at a time (lecture 43, the inversion count). */
export function mount(body) {
  let preset = T.presets[0];
  let run = mergeCountRun(preset.a, preset.b);
  let rowA = null;
  let rowB = null;
  let rowOut = null;
  let pairsEl = null;
  let cmpEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const named = (name, row) => h('div', { class: 'mg__row' }, h('span', { class: 'mg__name' }, name), row.el);

  function build(stage) {
    rowA = cellRow(preset.a, { label: T.rows.a });
    rowB = cellRow(preset.b, { label: T.rows.b });
    rowOut = cellRow(preset.a.concat(preset.b).map(() => '·'), { label: T.rows.out });
    pairsEl = h('b', { class: 'ar__n' });
    cmpEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'mg' },
      named(T.rows.a, rowA), named(T.rows.b, rowB), named(T.rows.out, rowOut),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.pairs), pairsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.cmp), cmpEl))));
  }

  const stepper = createStepper(body, {
    label: 'Counting pairs while merging', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      const last = s === run.steps.length - 1;
      const total = preset.a.length + preset.b.length;
      // when the front of B has just gone first, the values of A that are left (from the old front on) are the pairs counted by this step: they are drawn as "hit"
      const counted = step.kind === 'take' && step.side === 'b';
      rowA.mark((i) => (i < step.i ? 'done' : counted ? 'hit' : i === step.i && !last ? 'now' : ''));
      rowB.mark((j) => (j < step.j ? 'done' : j === step.j && !last ? 'now' : ''));
      rowA.pointers({ i: step.i });
      rowB.pointers({ j: step.j });
      for (let k = 0; k < total; k++) rowOut.value(k, k < step.out.length ? step.out[k] : '·');
      rowOut.mark((k) => (k < step.out.length ? (k === step.out.length - 1 ? 'hit' : 'range') : 'dim'));
      pairsEl.textContent = String(step.pairs);
      cmpEl.textContent = String(step.cmp);
    },
    caption(s) {
      if (s === 0) return T.start(preset.a.length, preset.b.length);
      const step = run.steps[s];
      const text = step.kind === 'copy' ? T.copy(step) : step.side === 'a' ? T.takeA(step) : T.takeB(step);
      return text + (s === run.steps.length - 1 ? T.done(run.pairs, preset.a.length, preset.b.length, run.cmp) : '');
    }
  });

  function change(next) {
    preset = next;
    run = mergeCountRun(preset.a, preset.b);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  return () => stepper.stop();
}
