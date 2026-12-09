import { h } from '../dom.js';
import { PLAY_MATRIX } from '../../../config/play-matrix.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { staircaseRun } from '../traces/problems.js';

export const SHEET = 'matrix';
const T = PLAY_MATRIX.staircase;

/** Searching a matrix sorted along its rows and columns from the top-right corner: every look rules out a row or a column (lecture 14). */
export function mount(body) {
  const matrix = T.matrix;
  const n = matrix.length;
  const m = matrix[0].length;
  let choice = 0;
  let run = staircaseRun(matrix, T.targets[choice]);
  let grid = null;

  const buttons = T.targets.map((target, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, String(target)));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    grid = cellGrid(matrix, { label: T.grid });
    stage.replaceChildren(h('div', { class: 'sc' }, h('p', { class: 'ds__label' }, T.grid), grid.el));
  }

  /** Where the walk stands after `s` looks: the corner it will look at next, or null once it has left the grid or found the price. */
  function next(s) {
    if (s === 0) return { i: 0, j: m - 1 };
    const last = run.steps[s - 1];
    if (last.action === 'found') return null;
    const i = last.action === 'down' ? last.i + 1 : last.i;
    const j = last.action === 'left' ? last.j - 1 : last.j;
    return i < n && j >= 0 ? { i, j } : null;
  }

  const stepper = createStepper(body, {
    label: 'Searching a sorted matrix', unit: T.unit, count: run.steps.length + 1, autoPlayMs: 1500, build,
    render(s) {
      const at = next(s);
      const looked = run.steps.slice(0, s);
      const last = looked[looked.length - 1];
      // the shaded block is what is still possible: the rows from the walk down, and the columns from the walk to the left
      grid.mark((i, j) => (last && last.i === i && last.j === j ? 'hit' : looked.some((x) => x.i === i && x.j === j) ? 'done' : at && i >= at.i && j <= at.j ? 'range' : 'dim'));
      grid.point({ row: at ? at.i : null, col: at ? at.j : null });
    },
    caption(s) {
      const target = T.targets[choice];
      if (s === 0) return T.start(target);
      const step = run.steps[s - 1];
      const text = step.action === 'found' ? T.found(step, n * m) : step.action === 'left' ? T.left(step, target) : T.down(step, target);
      return text + (s === run.steps.length && !run.found ? T.missing(run.steps.length, n * m) : '');
    }
  });

  function change(next2) {
    choice = next2;
    run = staircaseRun(matrix, T.targets[choice]);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    stepper.setCount(run.steps.length + 1, 0);
  }
  return () => stepper.stop();
}
