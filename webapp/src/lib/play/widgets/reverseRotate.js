import { h } from '../dom.js';
import { PLAY_ARRAYS } from '../../../config/play-arrays.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { reverseSteps, rotationPhases, rotationWrites } from '../traces/arrays.js';

export const SHEET = 'arrays';
const T = PLAY_ARRAYS.reverse;

/** Reversing in place with two pointers, and rotating left by three reversals (lecture 9). */
export function mount(body) {
  let choice = 1; // the lecture's rotation of [1 … 7] by 3
  let setup = null;
  let phases = [];
  let steps = [];
  let shift = 0;
  let row = null;

  function prepare() {
    setup = T.presets[choice];
    const n = setup.values.length;
    shift = setup.k == null ? 0 : setup.k % n;
    phases = setup.k == null ? [[0, n - 1]] : rotationPhases(n, setup.k);
    steps = reverseSteps(setup.values, phases);
  }
  prepare();

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const phaseName = (phase) => (setup.k == null ? T.whole : T.phases(setup.values.length, shift)[phase === phases.length - 1 ? 2 : phase]);

  function build(stage) {
    row = cellRow(setup.values, { label: setup.label });
    stage.replaceChildren(h('div', { class: 'rr' }, row.el));
  }

  const stepper = createStepper(body, {
    label: 'Reversing and rotating', unit: T.unit, count: steps.length, autoPlayMs: 1200, build,
    render(i) {
      const step = steps[i];
      const [from, to] = step.phase < 0 ? [-1, -1] : phases[step.phase];
      step.array.forEach((value, k) => row.value(k, value));
      row.mark((k) => (k === step.lo || k === step.hi ? 'now' : k >= from && k <= to ? 'range' : ''));
      row.pointers(step.phase < 0 ? {} : { lo: step.lo, hi: step.hi });
    },
    caption(i) {
      if (i === 0) return steps.length === 1 ? T.start(setup, shift) + ' Nothing to do.' : T.start(setup, shift);
      const step = steps[i];
      const text = T.swap(phaseName(step.phase), step.lo, step.hi);
      return text + (i === steps.length - 1 ? T.done(setup, step.array, rotationWrites(setup.values.length, setup.k ?? 0)) : '');
    }
  });

  function change(next) {
    choice = next;
    prepare();
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(steps.length, 0);
  }
  return () => stepper.stop();
}
