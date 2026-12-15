import { h } from '../dom.js';
import { PLAY_MATHS } from '../../../config/play-maths.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { carryAddSteps } from '../traces/numbers.js';

export const SHEET = 'maths';
const T = PLAY_MATHS.carryAdd;
const COLUMNS = Array.from({ length: T.width }, (_, k) => String(T.width - 1 - k));

/** The bits of `value` as a row of cells, the highest first. */
const bitsOf = (value) => Array.from({ length: T.width }, (_, k) => (value >> (T.width - 1 - k)) & 1);

/** Adding two numbers with XOR and AND: the sum without carries, plus the carries one place to the left, until no carry is left (lecture 38). */
export function mount(body) {
  let choice = 0;
  let [a, b] = T.presets[choice];
  let run = carryAddSteps(a, b);
  let grid = drawGrid();
  const sumEl = h('b', { class: 'ar__n' });
  const carryEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map(([x, y], i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, `${x} + ${y}`));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function drawGrid() {
    return cellGrid([bitsOf(a), bitsOf(b)], { label: T.grid, compact: true, rowLabels: T.rows, colLabels: COLUMNS });
  }

  function build(stage) {
    grid = drawGrid();
    stage.replaceChildren(h('div', { class: 'kd' },
      h('p', { class: 'ds__label' }, T.grid), grid.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.rows[0]), sumEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.rows[1]), carryEl))));
  }

  const stepper = createStepper(body, {
    label: 'Adding with XOR and carries', unit: T.unit, count: run.steps.length, autoPlayMs: 1900, build,
    render(i) {
      const step = run.steps[i];
      bitsOf(step.sum).forEach((bit, k) => grid.value(0, k, bit));
      bitsOf(step.carry).forEach((bit, k) => grid.value(1, k, bit));
      // the places where both numbers of the round had a 1 are lit in the sum row, and the carries that they became in the carry row
      const lit = (value, k) => ((value >> (T.width - 1 - k)) & 1) === 1;
      grid.mark((r, k) => (r === 1 ? (i > 0 && lit(step.carry, k) ? 'hit' : '') : (i > 0 && lit(step.both, k) ? 'now' : '')));
      sumEl.textContent = String(step.sum);
      carryEl.textContent = String(step.carry);
    },
    caption(i) {
      const step = run.steps[i];
      if (i === 0) return T.start(a, b);
      return T.step(step) + (i === run.steps.length - 1 ? T.done(a, b, run) : '');
    }
  });

  function change(next) {
    choice = next;
    [a, b] = T.presets[choice];
    run = carryAddSteps(a, b);
    buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(k === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
