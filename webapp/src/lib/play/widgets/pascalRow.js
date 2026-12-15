import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { pascalRowSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.pascalRow;

/** A list of cell numbers in a sentence. */
const list = (xs) => xs.join(', ');

/** Choosing r of n items with one row of Pascal's triangle, updated in place from the right (lecture 37). */
export function mount(body) {
  let choice = 0;
  let { n, r, m } = T.presets[choice];
  let run = pascalRowSteps(n, r, m);
  let row = cellRow(run.steps[0].row, { label: T.row(r) });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    row = cellRow(run.steps[0].row, { label: T.row(r) });
    stage.replaceChildren(h('div', { class: 'kd' }, h('p', { class: 'ds__label' }, T.row(r)), row.el));
  }

  const stepper = createStepper(body, {
    label: 'One row of Pascal\'s triangle, updated in place', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      step.row.forEach((value, j) => row.value(j, value));
      // the cells changed by this item are solid; the answer cell is outlined
      row.mark((j) => (step.changed.includes(j) ? 'hit' : j === r ? 'range' : ''));
      row.pointers({ r });
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(n, r, m);
      return T.step(step, m, list) + (i === run.steps.length - 1 ? T.done(n, r, m, run.value) : '');
    }
  });

  function change(next) {
    choice = next;
    ({ n, r, m } = T.presets[choice]);
    run = pascalRowSteps(n, r, m);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
