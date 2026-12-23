import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { heapTree } from '../heapTree.js';
import { createStepper } from '../stepper.js';
import { medianRun } from '../traces/median.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.twoHeaps;
const CAPACITY = 5;

/** The running median of a stream with two heaps, the lower half in a max-heap and the upper half in a min-heap (lecture 69). */
export function mount(body) {
  let preset = T.presets[0];
  let run = medianRun(preset.values);
  let stream = null;
  let lowTree = null;
  let highTree = null;
  let medians = null;
  let medianEl = null;
  let opsEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    stream = cellRow(preset.values, { label: T.stream });
    lowTree = heapTree(CAPACITY);
    highTree = heapTree(CAPACITY);
    medians = cellRow(preset.values.map(() => T.blank), { label: T.medians });
    medianEl = h('b', { class: 'ar__n' });
    opsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.stream), stream.el,
      h('p', { class: 'fl__legend' }, T.low), h('div', { class: 'hp' }, lowTree.svg),
      h('p', { class: 'fl__legend' }, T.high), h('div', { class: 'hp' }, highTree.svg),
      h('p', { class: 'fl__legend' }, T.medians), medians.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('range', T.zones.range)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.median), medianEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.ops), opsEl))));
  }

  const stepper = createStepper(body, {
    label: 'The running median with two heaps', unit: T.unit, count: run.steps.length, autoPlayMs: 1500, build,
    render(s) {
      const step = run.steps[s];
      const settled = step.kind === 'back' || step.kind === 'even';
      const moved = (side, tree) => (i) => (step.side === side && tree[i] === step.value && i === tree.indexOf(step.value) ? 'now' : settled && side === 'low' && i === 0 ? 'range' : '');
      lowTree.set(step.low, moved('low', step.low));
      highTree.set(step.high, moved('high', step.high));
      stream.mark((i) => (i === step.i ? 'now' : i < step.i ? 'dim' : ''));
      stream.pointers(step.i >= 0 && step.kind !== 'done' ? { i: step.i } : {});
      for (let j = 0; j < medians.length; j++) medians.value(j, step.medians[j] ?? T.blank);
      medians.mark((j) => (j < step.medians.length ? 'done' : ''));
      medianEl.textContent = step.medians.length ? String(step.medians[step.medians.length - 1]) : T.blank;
      opsEl.textContent = String(step.ops);
    },
    caption(s) {
      const step = run.steps[s];
      const info = { ...step, n: preset.values.length };
      return step.kind === 'start' ? T.start(info) : T[step.kind](info);
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = medianRun(preset.values);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
