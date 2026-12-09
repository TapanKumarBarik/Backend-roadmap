import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { sortRun, inversionCount, parseNumbers, SORTS } from '../traces/sorting.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.lab;

/** Selection, bubble and insertion sort on a list, one comparison at a time, with the comparisons, the moves and the pairs still out of order counted (lecture 17). */
export function mount(body) {
  /** @type {import('../traces/sorting.js').SortKind} */
  let kind = 'selection';
  let values = T.lists[0].values.slice();
  let run = sortRun(kind, values);
  let row = null;
  const meter = {};

  const sortButtons = SORTS.map((k) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change({ kind: k }) }, T.sorts[k]));
  const listButtons = T.lists.map((list) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change({ values: list.values.slice() }) }, list.label));
  const input = h('input', { type: 'text', class: 'lec-input lec-input--plain', maxlength: '26', value: values.join(' '), inputmode: 'numeric', spellcheck: 'false', 'aria-label': T.own });
  input.addEventListener('input', () => {
    const typed = parseNumbers(input.value, 8, 2);
    if (typed) change({ values: typed }, true);
  });
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.sortLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.sortLabel }, ...sortButtons)),
    h('div', { class: 'lec-field' }, h('span', {}, T.listLabel), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.listLabel }, ...listButtons)),
    h('label', { class: 'lec-field' }, h('span', {}, T.own), input)));

  function build(stage) {
    row = cellRow(values, { label: T.row });
    const meterEl = (key) => {
      meter[key] = h('b', { class: 'ar__n' });
      return h('p', { class: 'ar__meter' }, h('span', {}, T.meters[key]), meter[key]);
    };
    stage.replaceChildren(h('div', { class: 'so' }, row.el, h('div', { class: 'ar__meters' }, meterEl('cmp'), meterEl('moves'), meterEl('wrong'))));
  }

  /** How each cell looks after step `s`: the sorted part, the cells being compared, and (selection sort) the smallest so far. */
  function marks(step) {
    const [from, to] = step.sorted;
    return (i) => {
      if (step.kind === 'done') return 'range';
      if (step.pair && step.pair.includes(i)) return step.swap ? 'hit' : 'now';
      if (kind === 'selection' && step.kind === 'compare') {
        if (i === step.j) return 'now';
        if (i === step.low) return 'hit';
      }
      if (step.kind === 'place') {
        if (i === step.i) return step.swap ? 'hit' : 'now';
        if (i === step.low && step.swap) return 'now';
      }
      if (i >= from && i < to) return kind === 'insertion' ? 'range' : 'done';
      return '';
    };
  }

  const stepper = createStepper(body, {
    label: 'Sorting by comparing', unit: T.unit, count: run.steps.length, autoPlayMs: 900, build,
    render(s) {
      const step = run.steps[s];
      row.mark(marks(step));
      values.forEach((_, i) => row.value(i, step.values[i]));
      row.pointers(kind === 'selection' && step.kind === 'compare' ? { i: step.i, j: step.j } : kind === 'selection' && step.kind === 'place' ? { i: step.i } : {});
      meter.cmp.textContent = String(step.cmp);
      meter.moves.textContent = String(step.moves);
      meter.wrong.textContent = String(inversionCount(step.values));
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start[kind](values.length);
      if (step.kind === 'done') return T.done(kind, values.length, run.cmp, run.moves);
      if (step.kind === 'place') return T.selectionPlace(step);
      if (kind === 'selection') return T.selectionLook(step);
      const next = run.steps[s + 1];
      const text = T.neighbours(step);
      if (kind === 'insertion') return text + (step.swap ? '' : T.insertionStop);
      return text + (next && next.kind === 'compare' && next.pair[0] === 0 ? T.bubbleDone : ''); // the next walk starts over at the front
    }
  });

  function change(next, typed) {
    if (next.kind) kind = next.kind;
    if (next.values) values = next.values;
    run = sortRun(kind, values);
    sortButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(SORTS[i] === kind)));
    listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.lists[i].values.join() === values.join())));
    if (!typed) input.value = values.join(' ');
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  sortButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(SORTS[i] === kind)));
  listButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(T.lists[i].values.join() === values.join())));
  return () => stepper.stop();
}
