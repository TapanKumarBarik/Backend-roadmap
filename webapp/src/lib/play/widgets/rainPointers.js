import { h } from '../dom.js';
import { PLAY_ARRAYS } from '../../../config/play-arrays.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { rainPointersSteps } from '../traces/arrays.js';

export const SHEET = 'arrays';
const T = PLAY_ARRAYS.rainPointers;

/** Rain water with two pointers (lecture 31): the lower end is worked out and its pointer moves in, with the tallest bar carried from each end. */
export function mount(body) {
  let choice = 0;
  let heights = T.presets[choice].values;
  let run = rainPointersSteps(heights);
  let bars = cellRow(heights, { label: T.bars });
  let water = cellRow(heights.map(() => T.none), { label: T.water });
  const leftEl = h('b', { class: 'ar__n' });
  const rightEl = h('b', { class: 'ar__n' });
  const totalEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    bars = cellRow(heights, { label: T.bars });
    water = cellRow(heights.map(() => T.none), { label: T.water });
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.bars), bars.el,
      h('p', { class: 'ds__label' }, T.water), water.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.left), leftEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.right), rightEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.total), totalEl))));
  }

  const stepper = createStepper(body, {
    label: 'Rain water with two pointers', unit: T.unit, count: run.steps.length, autoPlayMs: 1600, build,
    render(i) {
      const step = run.steps[i];
      // the bars that are done are faded, the one just worked out is lit, the ones between the pointers are still to do
      bars.mark((k) => (k === step.at ? 'now' : step.water[k] !== null ? 'dim' : ''));
      bars.pointers({ lo: step.lo, hi: step.hi });
      step.water.forEach((w, k) => water.value(k, w === null ? T.none : w));
      water.mark((k) => (step.water[k] === null ? 'dim' : step.water[k] > 0 ? 'hit' : 'range'));
      leftEl.textContent = String(step.left);
      rightEl.textContent = String(step.right);
      totalEl.textContent = String(step.total);
    },
    caption(i) {
      const step = run.steps[i];
      if (step.kind === 'start') return T.start;
      if (step.kind === 'meet') return T.meet(step, heights);
      return step.kind === 'left' ? T.left_step(step, heights) : T.right_step(step, heights);
    }
  });

  function change(next) {
    choice = next;
    heights = T.presets[choice].values;
    run = rainPointersSteps(heights);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
