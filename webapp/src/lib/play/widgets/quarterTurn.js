import { h } from '../dom.js';
import { PLAY_MATRIX } from '../../../config/play-matrix.js';
import { cellGrid } from '../cells.js';
import { createStepper } from '../stepper.js';
import { rotatedCell, rotationStages } from '../traces/matrix.js';

export const SHEET = 'matrix';
const T = PLAY_MATRIX.rotate;

/** A quarter turn as a transpose and a reversal, following one chosen cell through both moves (lecture 13). */
export function mount(body) {
  const n = T.matrix.length;
  let turn = 0;
  let stages = rotationStages(T.matrix, T.turns[turn].clockwise);
  let followed = T.matrix[0][1]; // an edge cell: the centre one stays put, which says little
  let current = 0;
  let grid = null;
  let title = null;

  const buttons = T.turns.map((t, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', 'aria-pressed': String(i === turn), onClick: () => change(i) }, t.label));
  body.replaceChildren(h('div', { class: 'lec-controls' }, h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const where = (matrix) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (matrix[i][j] === followed) return [i, j];
    return [0, 0];
  };

  function build(stage) {
    grid = cellGrid(stages[0], { label: T.titles(true)[0], onPick: (i, j) => { followed = stages[current][i][j]; stepper.go(current); } });
    title = h('p', { class: 'ds__label' });
    stage.replaceChildren(h('div', { class: 'rt' }, title, grid.el, h('p', { class: 'mx__hint' }, T.pick)));
  }

  const stepper = createStepper(body, {
    label: 'Rotating a matrix', unit: T.unit, count: 3, autoPlayMs: 2200, build,
    render(s) {
      current = s;
      title.textContent = T.titles(T.turns[turn].clockwise)[s];
      stages[s].forEach((row, i) => row.forEach((value, j) => grid.value(i, j, value)));
      grid.mark((i, j) => (stages[s][i][j] === followed ? 'hit' : ''));
    },
    caption(s) {
      const clockwise = T.turns[turn].clockwise;
      const at = where(stages[0]);
      if (s === 0) return T.start(followed, at);
      if (s === 1) return T.transpose(followed, at, where(stages[1]));
      return T.turn(clockwise, followed, at, rotatedCell(at[0], at[1], n, clockwise));
    }
  });

  function change(next) {
    turn = next;
    stages = rotationStages(T.matrix, T.turns[turn].clockwise);
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === turn)));
    stepper.go(current);
  }
  return () => stepper.stop();
}
