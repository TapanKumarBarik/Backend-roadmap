import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { pairRemainderSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.pairRemainders;

/** Counting the pairs with a sum divisible by m by carrying how many items had each remainder (lecture 34). */
export function mount(body) {
  let choice = 0;
  let { values, m } = T.presets[choice];
  let run = pairRemainderSteps(values, m);
  let items = cellRow(values, { label: T.items });
  let counts = cellRow(new Array(m).fill(0), { label: T.counts });
  const totalEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    items = cellRow(values, { label: T.items });
    counts = cellRow(new Array(m).fill(0), { label: T.counts });
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.items), items.el,
      h('p', { class: 'ds__label' }, T.counts), counts.el,
      h('div', { class: 'ar__meters' }, h('p', { class: 'ar__meter' }, h('span', {}, T.total), totalEl))));
  }

  const stepper = createStepper(body, {
    label: 'Pairs with a sum divisible by m', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      const at = i - 1;
      // the item being read is lit; the earlier items that pair with it are tinted; later ones are faded
      items.mark((k) => (k === at ? 'now' : k < at && values[k] % m === step.need ? 'hit' : k > at ? 'dim' : ''));
      items.pointers(step.i === null ? {} : { i: step.i });
      step.seen.forEach((c, r) => counts.value(r, c));
      counts.mark((r) => (step.i === null ? '' : r === step.need ? 'hit' : r === step.r ? 'now' : ''));
      totalEl.textContent = String(step.total);
    },
    caption(i) {
      const step = run.steps[i];
      if (step.i === null) return T.start(m);
      return T.step(step, m, values) + (i === run.steps.length - 1 ? T.done(values.length, run.total) : '');
    }
  });

  function change(next) {
    choice = next;
    ({ values, m } = T.presets[choice]);
    run = pairRemainderSteps(values, m);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
