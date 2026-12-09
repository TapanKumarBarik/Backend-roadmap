import { h } from '../dom.js';
import { PLAY_PREFIX } from '../../../config/play-prefix.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { differenceRun } from '../traces/prefix.js';

export const SHEET = 'prefix';
const T = PLAY_PREFIX.diff;

/** Range updates recorded in a difference array, one update at a time (lecture 11): two writes each, and the running sum of D is the array. */
export function mount(body) {
  const run = differenceRun(T.n, T.updates);
  const dRow = cellRow(run.steps[0].D, { label: T.dLabel });
  const aRow = cellRow(run.steps[0].array, { label: T.arrayLabel });
  const slowEl = h('b', { class: 'ar__n' });
  const fastEl = h('b', { class: 'ar__n' });

  function build(stage) {
    stage.replaceChildren(h('div', { class: 'df' },
      h('p', { class: 'ds__label' }, T.dLabel), dRow.el,
      h('p', { class: 'ds__label' }, T.arrayLabel), aRow.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.slow), slowEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.fast), fastEl))));
  }

  const stepper = createStepper(body, {
    label: 'The difference array', unit: T.unit, count: run.steps.length, autoPlayMs: 2200, build,
    render(i) {
      const step = run.steps[i];
      step.D.forEach((d, k) => dRow.value(k, d));
      step.array.forEach((a, k) => aRow.value(k, a));
      dRow.mark((k) => (step.touched.includes(k) ? 'hit' : ''));
      aRow.mark((k) => (step.update && k >= step.update.l && k <= step.update.r ? 'range' : ''));
      slowEl.textContent = String(step.naiveSteps);
      fastEl.textContent = String(step.diffSteps);
    },
    caption(i) {
      if (i === 0) return T.start;
      return T.step(run.steps[i].update) + (i === run.steps.length - 1 ? T.done(run.steps[i].naiveSteps) : '');
    }
  });
  return () => stepper.stop();
}
