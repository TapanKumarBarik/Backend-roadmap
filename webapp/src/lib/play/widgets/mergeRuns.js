import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { mergeRun } from '../traces/sorting.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.merge;

/** Merging two sorted runs into one: the front of each run is compared, the smaller goes to the merged list, and what is left of the other run is copied (lecture 42). */
export function mount(body) {
  let preset = T.presets[0];
  let run = mergeRun(preset.a, preset.b);
  let rowA = null;
  let rowB = null;
  let rowOut = null;
  let cmpEl = null;
  let placedEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const named = (name, row) => h('div', { class: 'mg__row' }, h('span', { class: 'mg__name' }, name), row.el);

  function build(stage) {
    rowA = cellRow(preset.a, { label: T.rows.a });
    rowB = cellRow(preset.b, { label: T.rows.b });
    rowOut = cellRow(preset.a.concat(preset.b).map(() => '·'), { label: T.rows.out });
    cmpEl = h('b', { class: 'ar__n' });
    placedEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'mg' },
      named(T.rows.a, rowA), named(T.rows.b, rowB), named(T.rows.out, rowOut),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.cmp), cmpEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.placed), placedEl))));
  }

  const stepper = createStepper(body, {
    label: 'Merging two sorted runs', unit: T.unit, count: run.steps.length, autoPlayMs: 1300, build,
    render(s) {
      const step = run.steps[s];
      const total = preset.a.length + preset.b.length;
      // a value of a run that is already in the merged list is spent; the front of a run, the value that is compared next, is the one drawn as "now"
      rowA.mark((i) => (i < step.i ? 'done' : i === step.i && s < run.steps.length - 1 ? 'now' : ''));
      rowB.mark((i) => (i < step.j ? 'done' : i === step.j && s < run.steps.length - 1 ? 'now' : ''));
      rowA.pointers({ i: step.i });
      rowB.pointers({ j: step.j });
      for (let k = 0; k < total; k++) rowOut.value(k, k < step.out.length ? step.out[k] : '·');
      rowOut.mark((k) => (k < step.out.length ? (k === step.out.length - 1 ? 'hit' : 'range') : 'dim'));
      cmpEl.textContent = String(step.cmp);
      placedEl.textContent = String(step.out.length);
    },
    caption(s) {
      if (s === 0) return T.start(preset.a.length, preset.b.length);
      const step = run.steps[s];
      const text = step.kind === 'take' ? T.take(step) : T.copy(step);
      return text + (s === run.steps.length - 1 ? T.done(run.values.length, run.cmp) : '');
    }
  });

  function change(next) {
    preset = next;
    run = mergeRun(preset.a, preset.b);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.presets[i] === preset)));
  return () => stepper.stop();
}
