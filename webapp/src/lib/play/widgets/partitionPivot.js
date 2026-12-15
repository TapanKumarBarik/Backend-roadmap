import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { createStepper } from '../stepper.js';
import { partitionRun, PIVOT_RULES } from '../traces/sorting.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.partition;

/** One partition of a list around a pivot: smaller values to the front, the pivot swapped into its place, and what the split looks like (lecture 44, quicksort). */
export function mount(body) {
  let preset = T.presets[0];
  /** @type {'first' | 'middle' | 'last'} */
  let rule = 'last';
  let run = partitionRun(preset.values, rule);
  let row = null;
  let cmpEl = null;
  let leftEl = null;
  let rightEl = null;

  const listButtons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item, rule) }, item.label));
  const ruleButtons = PIVOT_RULES.map((name) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(preset, name) }, T.rules[name]));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseList), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseList }, ...listButtons)),
    h('div', { class: 'lec-field' }, h('span', {}, T.chooseRule), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.chooseRule }, ...ruleButtons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    row = cellRow(preset.values, { label: T.row });
    cmpEl = h('b', { class: 'ar__n' });
    leftEl = h('b', { class: 'ar__n' });
    rightEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' }, row.el,
      h('p', { class: 'fl__legend' }, key('hit', T.zones.small), key('range', T.zones.rest), key('plain', T.zones.unseen)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.cmp), cmpEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.left), leftEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.right), rightEl))));
  }

  const stepper = createStepper(body, {
    label: 'Partitioning around a pivot', unit: T.unit, count: run.steps.length, autoPlayMs: 1100, build,
    render(s) {
      const step = run.steps[s];
      const n = preset.values.length;
      const done = step.kind === 'place';
      const looked = step.kind === 'look' ? step.j : done ? n - 2 : -1;
      // smaller than the pivot: before i; looked at and not smaller: from i to the item just looked at; the pivot waits at the end until it is swapped into its place
      row.mark((k) => {
        if (done) return k < step.place ? 'hit' : k === step.place ? 'now' : 'range';
        return k === n - 1 ? 'now' : k < step.i ? 'hit' : k <= looked ? 'range' : '';
      });
      step.values.forEach((value, k) => row.value(k, value));
      row.pointers(done ? { pivot: step.place } : step.kind === 'look' ? { i: step.i, j: step.j } : { i: step.i });
      cmpEl.textContent = String(step.cmp);
      leftEl.textContent = done ? String(step.left) : '–';
      rightEl.textContent = done ? String(step.right) : '–';
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start(preset.values.length, rule, step.pivot, step.at);
      const text = step.kind === 'move' ? T.move(step) : step.kind === 'look' ? T.look(step) : T.place(step);
      return text + (step.kind === 'place' ? T.done(step.left, step.right, preset.values.length) : '');
    }
  });

  function press() {
    listButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset)));
    ruleButtons.forEach((button, k) => button.setAttribute('aria-pressed', String(PIVOT_RULES[k] === rule)));
  }

  function change(nextPreset, nextRule) {
    preset = nextPreset;
    rule = nextRule;
    run = partitionRun(preset.values, rule);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
