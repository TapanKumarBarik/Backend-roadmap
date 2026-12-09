import { h } from '../dom.js';
import { PLAY_ARRAYS } from '../../../config/play-arrays.js';
import { cellRow } from '../cells.js';
import { contributions, subarraySums } from '../traces/arrays.js';

export const SHEET = 'arrays';
const T = PLAY_ARRAYS.contribution;

/** Pick an item and see every subarray that contains it (lecture 10): (i + 1) × (n − i) of them, and its share of the total of all subarray sums. */
export function mount(body) {
  const values = T.values;
  const n = values.length;
  const sums = subarraySums(values);
  const run = contributions(values);
  let picked = 2; // a[2] = 4, the item in the most subarrays

  const row = cellRow(values, { label: T.choose, onPick: (i) => pick(i) });
  const line = h('p', { class: 'wb__line', 'aria-live': 'polite' });

  const cells = [];
  const grid = h('div', { class: 'ct__grid', style: `--ct-n:${n}` }, h('span', { class: 'ct__corner' }, `${T.start} ↓  ${T.end} →`));
  for (let j = 0; j < n; j++) grid.append(h('span', { class: 'ct__head' }, String(j)));
  for (let i = 0; i < n; i++) {
    grid.append(h('span', { class: 'ct__head' }, String(i)));
    for (let j = 0; j < n; j++) {
      if (j < i) { grid.append(h('span', { class: 'ct__gap', 'aria-hidden': 'true' })); continue; }
      const cell = h('span', { class: 'ct__cell' }, String(sums[i][j]));
      cells.push({ i, j, el: cell });
      grid.append(cell);
    }
  }

  function pick(next) {
    picked = next;
    row.mark((k) => (k === picked ? 'now' : ''));
    cells.forEach(({ i, j, el }) => {
      const inside = i <= picked && picked <= j;
      el.classList.toggle('is-in', inside);
      el.setAttribute('aria-label', T.cell(i, j, sums[i][j], inside));
    });
    line.textContent = T.line(n, picked, values[picked], run.counts, run.total);
  }

  body.replaceChildren(h('div', { class: 'ct' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), row.el),
    h('p', { class: 'ds__label' }, T.heading), grid,
    h('p', { class: 'ct__sum' }, T.sum(values, run.counts, run.total)),
    line));
  pick(picked);
  return null;
}
