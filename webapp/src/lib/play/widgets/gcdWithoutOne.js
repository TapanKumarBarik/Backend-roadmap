import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { deleteOneSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.gcdWithoutOne;

/** Deleting one item to leave the biggest gcd, from the gcd of every prefix and every suffix (lecture 35). */
export function mount(body) {
  let choice = 0;
  let { values } = T.presets[choice];
  let run = deleteOneSteps(values);
  let items = cellRow(values, { label: T.items });
  let prefix = cellRow(run.prefix, { label: T.prefix });
  let suffix = cellRow(run.suffix, { label: T.suffix });
  const withoutEl = h('b', { class: 'ar__n' });
  const bestEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    items = cellRow(values, { label: T.items });
    prefix = cellRow(run.prefix, { label: T.prefix });
    suffix = cellRow(run.suffix, { label: T.suffix });
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.items), items.el,
      h('p', { class: 'ds__label' }, T.prefix), prefix.el,
      h('p', { class: 'ds__label' }, T.suffix), suffix.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.without), withoutEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.best), bestEl))));
  }

  const stepper = createStepper(body, {
    label: 'Deleting one item to leave the biggest gcd', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      // the deleted item is lit; the parts left of it and right of it are tinted; the two numbers that are used sit under it
      items.mark((k) => (step.i === null ? '' : k === step.i ? 'now' : 'range'));
      items.pointers(step.i === null ? {} : { del: step.i });
      prefix.mark((k) => (step.i === null ? '' : k === step.i ? 'hit' : ''));
      suffix.mark((k) => (step.i === null ? '' : k === step.i + 1 ? 'hit' : ''));
      withoutEl.textContent = step.i === null ? '–' : String(step.without);
      bestEl.textContent = step.i === null ? '–' : String(step.best);
    },
    caption(i) {
      const step = run.steps[i];
      if (step.i === null) return T.start;
      return T.step(step, values) + (i === run.steps.length - 1 ? T.done(values.length, run.best, run.at, values) : '');
    }
  });

  function change(next) {
    choice = next;
    ({ values } = T.presets[choice]);
    run = deleteOneSteps(values);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
