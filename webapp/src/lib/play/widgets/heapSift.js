import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { heapTree } from '../heapTree.js';
import { createStepper } from '../stepper.js';
import { heapRun } from '../traces/heap.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.heapSift;
const CAPACITY = 7;

/** A min-heap as a tree and as an array, one swap at a time: values pushed and swapped up, the smallest popped and the last value swapped down (lecture 68). */
export function mount(body) {
  let preset = T.presets[0];
  let run = heapRun(/** @type {Parameters<typeof heapRun>[0]} */ (preset.ops));
  let tree = null;
  let row = null;
  let out = null;
  let swapsEl = null;
  let sizeEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    tree = heapTree(CAPACITY);
    row = cellRow(Array.from({ length: CAPACITY }, () => T.blank), { label: T.row });
    const pops = preset.ops.filter((op) => op[0] === 'pop').length;
    out = cellRow(Array.from({ length: Math.max(1, pops) }, () => T.blank), { label: T.out });
    swapsEl = h('b', { class: 'ar__n' });
    sizeEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.tree), h('div', { class: 'hp' }, tree.svg),
      h('p', { class: 'fl__legend' }, T.row), row.el,
      h('p', { class: 'fl__legend' }, T.out), out.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('range', T.zones.range)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.swaps), swapsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.size), sizeEl))));
  }

  const stepper = createStepper(body, {
    label: 'A heap, one swap at a time', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(s) {
      const step = run.steps[s];
      const state = (i) => (i === step.at ? 'now' : i === step.from ? 'range' : '');
      tree.set(step.a, state);
      for (let j = 0; j < CAPACITY; j++) row.value(j, j < step.a.length ? step.a[j] : T.blank);
      row.mark((j) => (j < step.a.length ? state(j) || 'hit' : 'dim'));
      for (let j = 0; j < out.length; j++) out.value(j, step.out[j] ?? T.blank);
      out.mark((j) => (j < step.out.length ? 'done' : ''));
      swapsEl.textContent = String(step.swaps);
      sizeEl.textContent = String(step.a.length);
    },
    caption(s) {
      const step = run.steps[s];
      if (step.kind === 'start') return T.start;
      return T[step.kind]({ ...step, size: step.a.length, front: step.a[0] });
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = heapRun(/** @type {Parameters<typeof heapRun>[0]} */ (preset.ops));
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
