import { h } from '../dom.js';
import { PLAY_ARRAYS } from '../../../config/play-arrays.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { pickSidesSteps } from '../traces/arrays.js';

export const SHEET = 'arrays';
const T = PLAY_ARRAYS.pickSides;

/** Taking B items from the two ends, one item at a time moved from the front to the back (lecture 32): the taken cells are solid, the total changes by two numbers. */
export function mount(body) {
  let choice = 0;
  let { values, take } = T.presets[choice];
  let run = pickSidesSteps(values, take);
  let row = cellRow(values, { label: T.choose });
  const totalEl = h('b', { class: 'ar__n' });
  const bestEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    row = cellRow(values, { label: T.choose });
    stage.replaceChildren(h('div', { class: 'kd' }, row.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.total), totalEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.best), bestEl))));
  }

  const stepper = createStepper(body, {
    label: 'Picking items from both ends', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(i) {
      const step = run.steps[i];
      const n = values.length;
      const backFrom = n - (take - step.k); // the taken items at the back are index backFrom .. n - 1
      row.mark((k) => {
        if (k === step.back) return 'now';
        if (k < step.k || k >= backFrom) return 'hit';
        return 'dim';
      });
      row.pointers(step.out === null ? {} : { out: step.out, in: step.back });
      totalEl.textContent = String(step.total);
      bestEl.textContent = String(step.best);
    },
    caption(i) {
      const step = run.steps[i];
      const text = step.out === null ? T.start(step, take) : T.move(step, values, take);
      return text + (i === run.steps.length - 1 ? T.done(step, take) : '');
    }
  });

  function change(next) {
    choice = next;
    ({ values, take } = T.presets[choice]);
    run = pickSidesSteps(values, take);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
