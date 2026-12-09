import { h } from '../dom.js';
import { PLAY_ARRAYS } from '../../../config/play-arrays.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { kadaneSteps } from '../traces/arrays.js';

export const SHEET = 'arrays';
const T = PLAY_ARRAYS.kadane;

/** Kadane's algorithm one index at a time (lecture 10): the best subarray that ends here either starts fresh or extends the one before it. */
export function mount(body) {
  let choice = 0;
  let values = T.presets[choice].values;
  let run = kadaneSteps(values);
  let row = null;
  let hereEl = null;
  let bestEl = null;

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    row = cellRow(values, { label: T.choose });
    hereEl = h('b', { class: 'ar__n' });
    bestEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'kd' }, row.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.here), hereEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.best), bestEl))));
  }

  const stepper = createStepper(body, {
    label: "Kadane's algorithm", unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(i) {
      const step = run.steps[i];
      // the run that ends here, a[start..i], is tinted; the best run so far is solid
      row.mark((k) => (k >= step.bestStart && k <= step.bestEnd ? 'hit' : k >= step.start && k <= i ? 'range' : k > i ? 'dim' : ''));
      row.pointers({ i, ...(step.start !== i ? { start: step.start } : {}) });
      hereEl.textContent = String(step.here);
      bestEl.textContent = String(step.best);
    },
    caption(i) {
      const step = run.steps[i];
      const text = i === 0 ? T.first(step.value) : T.step(step);
      return text + (i === run.steps.length - 1 ? T.done(run.best, run.lo, run.hi, values.slice(run.lo, run.hi + 1)) : '');
    }
  });

  function change(next) {
    choice = next;
    values = T.presets[choice].values;
    run = kadaneSteps(values);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
