import { h } from '../dom.js';
import { PLAY_MATRIX } from '../../../config/play-matrix.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { ringRotateRun } from '../traces/problems.js';

export const SHEET = 'matrix';
const T = PLAY_MATRIX.ring;

/** Rotating a square matrix in place, one four-cell cycle at a time, ring by ring (lecture 14). */
export function mount(body) {
  const run = ringRotateRun(T.matrix);
  const grid = cellGrid(run.steps[0].matrix, { label: T.grid });

  function build(stage) {
    stage.replaceChildren(h('div', { class: 'rg' }, h('p', { class: 'ds__label' }, T.grid), grid.el));
  }

  const stepper = createStepper(body, {
    label: 'Rotating ring by ring', unit: T.unit, count: run.steps.length, autoPlayMs: 2000, build,
    render(s) {
      run.steps[s].matrix.forEach((row, i) => row.forEach((value, j) => grid.value(i, j, value)));
      const moved = new Set();
      run.steps.slice(1, s + 1).forEach((step) => Object.values(step.cycle.cells).forEach(([i, j]) => moved.add(`${i},${j}`)));
      const now = new Set(s > 0 ? Object.values(run.steps[s].cycle.cells).map(([i, j]) => `${i},${j}`) : []);
      grid.mark((i, j) => (now.has(`${i},${j}`) ? 'hit' : moved.has(`${i},${j}`) ? 'done' : ''));
    },
    caption(s) {
      if (s === 0) return T.start;
      return T.step(run.steps[s].cycle) + (s === run.steps.length - 1 ? T.done : '');
    }
  });
  return () => stepper.stop();
}
