import { h } from './dom.js';

/**
 * A row of array cells the way the lectures draw arrays: the value in a box, its index under it, and a small slot for the names of the pointers that are on it (i, j,
 * left, right). A piece changes the cells with `mark` and `pointers` and never rebuilds them, so a step-through can redraw as often as it likes.
 *
 * @param {Array<string | number>} values
 * With `onPick`, every cell is a button that calls `onPick(index)` (a piece where the reader chooses an item).
 *
 * @param {{ label?: string, onPick?: (index: number) => void }} [options]
 */
export function cellRow(values, { label, onPick } = {}) {
  const slots = values.map((value, i) => {
    const v = h('b', { class: 'ar__v' }, String(value));
    const ptr = h('span', { class: 'ar__ptr' });
    const inner = [v, h('small', { class: 'ar__i' }, String(i)), ptr];
    const cell = onPick
      ? h('button', { type: 'button', class: 'ar__cell', 'aria-label': `${label ? `${label}, ` : ''}item ${i}: ${value}`, onClick: () => onPick(i) }, ...inner)
      : h('span', { class: 'ar__cell' }, ...inner);
    return { v, ptr, cell };
  });
  // eight to ten cells do not fit one line of a phone at the usual size, so they are drawn a little smaller there (see `.ar--tight` in play-pieces.css)
  const el = h('div', { class: values.length >= 8 && values.length <= 10 ? 'ar ar--tight' : 'ar', role: 'group', 'aria-label': label }, ...slots.map((slot) => slot.cell));
  return {
    el,
    length: slots.length,
    /** Writes `text` in cell i. */
    value(i, text) { slots[i].v.textContent = String(text); },
    /** `stateOf(i)` says how cell i looks: '' (plain), 'now', 'done', 'hit', 'range' or 'dim'. */
    mark(stateOf) { slots.forEach((slot, i) => { const state = stateOf(i); slot.cell.className = state ? `ar__cell is-${state}` : 'ar__cell'; }); },
    /** Puts each pointer's name under the cell it is on: `{ i: 2, j: 5 }`. A pointer off the end of the row is not drawn. */
    pointers(named) {
      const at = slots.map(() => []);
      for (const [name, index] of Object.entries(named)) if (Number.isInteger(index) && index >= 0 && index < slots.length) at[index].push(name);
      slots.forEach((slot, i) => { slot.ptr.textContent = at[i].join(', '); });
    }
  };
}

/**
 * A matrix drawn the way the lectures draw one: the cells in rows and columns, with the row numbers down the side and the column numbers along the top. Like `cellRow`, a piece
 * changes the cells with `mark` and `value` and never rebuilds them. With `onPick`, every cell is a button that calls `onPick(i, j)`. `rowLabels` and `colLabels` replace the
 * numbers 0, 1, 2 ... on the sides (a chart of bars has its levels down the side), and `compact` draws small cells for a wide grid.
 *
 * @param {Array<Array<string | number>>} rows
 * @param {{ label?: string, onPick?: (i: number, j: number) => void, rowLabels?: string[], colLabels?: string[], compact?: boolean }} [options]
 */
export function cellGrid(rows, { label, onPick, rowLabels, colLabels, compact } = {}) {
  const m = rows[0].length;
  const slots = rows.map((row, i) => row.map((value, j) => {
    const v = h('b', { class: 'ar__v' }, String(value));
    const cell = onPick
      ? h('button', { type: 'button', class: 'ar__cell mx__cell', 'aria-label': `${label ? `${label}, ` : ''}row ${i}, column ${j}: ${value}`, onClick: () => onPick(i, j) }, v)
      : h('span', { class: 'ar__cell mx__cell' }, v);
    return { v, cell };
  }));
  const head = (text) => h('small', { class: 'ar__i mx__h' }, text);
  const colHeads = Array.from({ length: m }, (_, j) => head(colLabels ? colLabels[j] : String(j)));
  const rowHeads = rows.map((_, i) => head(rowLabels ? rowLabels[i] : String(i)));
  const el = h('div', { class: compact ? 'mx mx--compact' : 'mx', role: 'group', 'aria-label': label, style: `--mx-m:${m}` },
    h('span', { 'aria-hidden': 'true' }),
    ...colHeads,
    ...slots.flatMap((row, i) => [rowHeads[i], ...row.map((slot) => slot.cell)]));
  return {
    el,
    rows: rows.length,
    cols: m,
    /** Writes `text` in the cell at row i, column j. */
    value(i, j, text) { slots[i][j].v.textContent = String(text); },
    /** `stateOf(i, j)` says how a cell looks: '' (plain), 'now', 'done', 'hit', 'range' or 'dim'. */
    mark(stateOf) { slots.forEach((row, i) => row.forEach((slot, j) => { const state = stateOf(i, j); slot.cell.className = state ? `ar__cell mx__cell is-${state}` : 'ar__cell mx__cell'; })); },
    /** Emphasises the number or label of one row and one column on the sides (`null` for none). */
    point({ row = null, col = null } = {}) {
      rowHeads.forEach((el2, i) => el2.classList.toggle('is-at', i === row));
      colHeads.forEach((el2, j) => el2.classList.toggle('is-at', j === col));
    }
  };
}
