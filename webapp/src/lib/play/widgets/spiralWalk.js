import { h } from '../dom.js';
import { PLAY_MATRIX } from '../../../config/play-matrix.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { spiralRun } from '../traces/matrix.js';

export const SHEET = 'matrix';
const T = PLAY_MATRIX.spiral;

/** Reading a matrix in spiral order, one cell at a time, with the four walls that shrink after each side (lecture 13). */
export function mount(body) {
  let choice = 0;
  let matrix = T.presets[choice].matrix;
  let run = spiralRun(matrix);
  let grid = null;
  let readEl = null;

  const buttons = T.presets.map((preset, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === choice), onClick: () => change(i) }, preset.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  function build(stage) {
    grid = cellGrid(matrix, { label: T.grid });
    readEl = h('div', { class: 'ar__chips' });
    stage.replaceChildren(h('div', { class: 'sp' }, grid.el, h('p', { class: 'ds__label' }, T.read), readEl));
  }

  const stepper = createStepper(body, {
    label: 'Spiral order', unit: T.unit, count: run.steps.length + 1, autoPlayMs: 800, build,
    render(s) {
      // step 0 has read nothing; step s has read the first s cells
      const at = s - 1;
      const walls = at >= 0 ? run.steps[at].walls : { top: 0, bottom: matrix.length - 1, left: 0, right: matrix[0].length - 1 };
      const readCells = new Set(run.steps.slice(0, Math.max(0, at)).map((x) => `${x.i},${x.j}`));
      grid.mark((i, j) => (at >= 0 && run.steps[at].i === i && run.steps[at].j === j ? 'hit' : readCells.has(`${i},${j}`) ? 'done' : i >= walls.top && i <= walls.bottom && j >= walls.left && j <= walls.right ? 'range' : ''));
      readEl.replaceChildren(...run.steps.slice(0, s).map((x) => h('span', { class: 'ar__chip' }, String(x.value))));
      if (s === 0) readEl.append(h('span', { class: 'ar__none' }, T.none));
    },
    caption(s) {
      if (s === 0) return T.start;
      return T.step(run.steps[s - 1]) + (s === run.steps.length ? T.done(matrix.length, matrix[0].length, run.order) : '');
    }
  });

  function change(next) {
    choice = next;
    matrix = T.presets[choice].matrix;
    run = spiralRun(matrix);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
    build(stepper.stage);
    stepper.setCount(run.steps.length + 1, 0);
  }
  return () => stepper.stop();
}
