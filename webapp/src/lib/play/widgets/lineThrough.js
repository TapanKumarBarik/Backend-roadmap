import { h } from '../dom.js';
import { PLAY_MATRIX } from '../../../config/play-matrix.js';
import { cellGrid } from '../cells.js';
import { lineCells, lineCount, lineKey } from '../traces/matrix.js';

export const SHEET = 'matrix';
const T = PLAY_MATRIX.lines;

/** Pick a cell and a kind of line: every cell on that line keeps one number the same (lecture 13). */
export function mount(body) {
  const matrix = T.matrix;
  const n = matrix.length;
  const m = matrix[0].length;
  let kind = 2; // a diagonal: the line that is hardest to see without the arithmetic
  let at = [1, 2];

  const grid = cellGrid(matrix, { label: T.grid, onPick: (i, j) => { at = [i, j]; draw(); } });
  const line = h('p', { class: 'wb__line', 'aria-live': 'polite' });
  const buttons = T.kinds.map((spec, i) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => { kind = i; draw(); } }, spec.label));

  function draw() {
    const spec = T.kinds[kind];
    const cells = lineCells(n, m, spec.kind, at[0], at[1]);
    const onLine = new Set(cells.map(([i, j]) => `${i},${j}`));
    grid.mark((i, j) => (i === at[0] && j === at[1] ? 'hit' : onLine.has(`${i},${j}`) ? 'range' : ''));
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === kind)));
    line.textContent = T.line(at[0], at[1], matrix[at[0]][at[1]], spec, lineKey(spec.kind, at[0], at[1]), cells.map(([i, j]) => matrix[i][j]), lineCount(spec.kind, n, m), n, m);
  }

  body.replaceChildren(h('div', { class: 'ln' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons)),
    grid.el,
    h('p', { class: 'mx__hint' }, T.pick),
    line));
  draw();
  return null;
}
