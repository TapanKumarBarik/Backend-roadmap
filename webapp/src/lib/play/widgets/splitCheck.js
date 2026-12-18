import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { splitRun } from '../traces/searching.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.split;

/** Allocate Books by halving on the limit: for each limit tried, the greedy cut of the books into students and whether that many students are enough (lecture 47). */
export function mount(body) {
  let preset = T.presets[0];
  let run = splitRun(preset.pages, preset.students);
  let row = null;
  let loopsEl = null;
  let neededEl = null;
  let limitEl = null;

  const listButtons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseList), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseList }, ...listButtons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(preset.pages, { label: T.row });
    loopsEl = h('b', { class: 'ar__n' });
    neededEl = h('b', { class: 'ar__n' });
    limitEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, row.el,
      h('p', { class: 'fl__legend' }, key('hit', T.zones.odd), key('range', T.zones.even), key('dim', T.zones.left)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.limit), limitEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.students), neededEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.looks), loopsEl))));
  }

  const stepper = createStepper(body, {
    label: 'Allocating books by halving on the limit', unit: T.unit, count: run.steps.length, autoPlayMs: 1800, build,
    render(s) {
      const step = run.steps[s];
      if (step.kind === 'look') {
        // students alternate between two looks so that the blocks can be told apart; the first book of each block carries the student's number
        row.mark((k) => (step.group[k] % 2 === 0 ? 'hit' : 'range'));
        /** @type {Record<string, number>} */
        const starts = {};
        step.group.forEach((g, k) => { if (k === 0 || step.group[k - 1] !== g) starts[`S${g + 1}`] = k; });
        row.pointers(starts);
        limitEl.textContent = String(step.mid);
        neededEl.textContent = String(step.needed);
      } else {
        row.mark(() => 'dim');
        row.pointers({});
        limitEl.textContent = step.kind === 'done' ? String(step.limit) : '–';
        neededEl.textContent = '–';
      }
      loopsEl.textContent = String(step.looks);
    },
    caption(s) {
      const step = run.steps[s];
      const base = { n: preset.pages.length, students: preset.students };
      if (step.kind === 'start') return T.start({ ...base, lo: step.lo, hi: step.hi });
      if (step.kind === 'look') return T.look({ ...base, ...step });
      return T.done({ ...base, ...step });
    }
  });

  function press() {
    listButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset)));
  }

  function change(next) {
    preset = next;
    run = splitRun(preset.pages, preset.students);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
