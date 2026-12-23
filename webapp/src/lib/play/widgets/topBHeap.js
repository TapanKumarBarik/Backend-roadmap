import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { heapTree } from '../heapTree.js';
import { createStepper } from '../stepper.js';
import { topBRun } from '../traces/heap.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.topB;

/** The b smallest values of a stream with a max-heap of size b: a value that does not beat the top of the heap is passed over (lecture 68). */
export function mount(body) {
  let preset = T.presets[0];
  let run = topBRun(preset.values, preset.b);
  let stream = null;
  let tree = null;
  let kept = null;
  let enteredEl = null;
  let swapsEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    stream = cellRow(preset.values, { label: T.stream });
    tree = heapTree(Math.max(3, preset.b));
    kept = cellRow(Array.from({ length: preset.b }, () => T.blank), { label: T.kept });
    enteredEl = h('b', { class: 'ar__n' });
    swapsEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      h('p', { class: 'fl__legend' }, T.stream), stream.el,
      h('p', { class: 'fl__legend' }, T.tree), h('div', { class: 'hp' }, tree.svg),
      h('p', { class: 'fl__legend' }, T.kept), kept.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('hit', T.zones.hit)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.entered), enteredEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.swaps), swapsEl))));
  }

  const stepper = createStepper(body, {
    label: 'The smallest values of a stream with a heap', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      const letIn = new Set();
      for (let k = 1; k <= s; k++) if (run.steps[k].kind === 'push' || run.steps[k].kind === 'replace') letIn.add(run.steps[k].i);
      stream.mark((i) => (i === step.i ? 'now' : letIn.has(i) ? 'hit' : i < step.i ? 'dim' : ''));
      stream.pointers(step.i >= 0 ? { i: step.i } : {});
      tree.set(step.heap, (i) => (i === 0 ? 'now' : ''));
      for (let j = 0; j < kept.length; j++) kept.value(j, step.kept[j] ?? T.blank);
      kept.mark((j) => (j < step.kept.length ? 'hit' : ''));
      enteredEl.textContent = `${step.entered} / ${Math.max(0, step.i + 1)}`;
      swapsEl.textContent = String(step.swaps);
    },
    caption(s) {
      const step = run.steps[s];
      const info = { ...step, n: preset.values.length, b: preset.b };
      return step.kind === 'start' ? T.start(info) : T[step.kind](info);
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = topBRun(preset.values, preset.b);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
