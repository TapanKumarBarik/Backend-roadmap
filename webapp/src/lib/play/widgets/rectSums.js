import { h } from '../dom.js';
import { PLAY_MATRIX } from '../../../config/play-matrix.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { rectSumSteps } from '../traces/matrix.js';

export const SHEET = 'matrix';
const T = PLAY_MATRIX.rectSums;

/** The sum of a rectangle from four blocks that start at the top-left corner: add the big one, take away the strip above and the strip to the left, put back the corner (lecture 33). */
export function mount(body) {
  const matrix = T.matrix;
  let choice = 0;
  let rect = T.presets[choice].rect;
  let run = rectSumSteps(matrix, rect[0], rect[1], rect[2], rect[3]);
  let grid = cellGrid(matrix, { label: T.grid, compact: true });
  const blockEl = h('b', { class: 'ar__n' });
  const runningEl = h('b', { class: 'ar__n' });

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    grid = cellGrid(matrix, { label: T.grid, compact: true });
    stage.replaceChildren(h('div', { class: 'rw' }, h('p', { class: 'ds__label' }, T.grid), grid.el,
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.block), blockEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.running), runningEl))));
  }

  const stepper = createStepper(body, {
    label: 'The sum of a rectangle from prefix sums', unit: T.unit, count: run.steps.length, autoPlayMs: 1800, build,
    render(i) {
      const step = run.steps[i];
      const [r1, c1, r2, c2] = rect;
      grid.mark((row, col) => {
        if (row >= r1 && row <= r2 && col >= c1 && col <= c2) return 'hit';
        return row < step.rows && col < step.cols ? 'range' : '';
      });
      blockEl.textContent = i === 0 ? '—' : `${step.sign > 0 ? '+' : '−'}${step.value}`;
      runningEl.textContent = String(step.running);
    },
    caption(i) {
      const step = run.steps[i];
      if (step.kind === 'start') return T.start(rect);
      return step.kind === 'corner' ? T.corner(step, run.sum) : T[step.kind](step);
    }
  });

  function change(next) {
    choice = next;
    rect = T.presets[choice].rect;
    run = rectSumSteps(matrix, rect[0], rect[1], rect[2], rect[3]);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  return () => stepper.stop();
}
