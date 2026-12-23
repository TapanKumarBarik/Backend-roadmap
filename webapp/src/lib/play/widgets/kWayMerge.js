import { h } from '../dom.js';
import { PLAY_SORTING } from '../../../config/play-sorting.js';
import { cellRow } from '../cells.js';
import { heapTree } from '../heapTree.js';
import { createStepper } from '../stepper.js';
import { kwayRun } from '../traces/kway.js';

export const SHEET = 'sorting';
const T = PLAY_SORTING.kWay;

/** Sorted lists merged with a heap that holds the front number of each list (lecture 69). */
export function mount(body) {
  let preset = T.presets[0];
  let run = kwayRun(preset.lists);
  let rows = [];
  let tree = null;
  let out = null;
  let opsEl = null;
  let sizeEl = null;

  const buttons = T.presets.map((item) => h('button', { type: 'button', class: 'ui-btn ui-btn--sm', onClick: () => change(item) }, item.label));
  body.replaceChildren(h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, T.choose), h('div', { class: 'lec-seg', role: 'group', 'aria-label': T.choose }, ...buttons))));

  const key = (state, words) => h('span', { class: 'fl__key' }, h('i', { class: `fl__swatch is-${state}`, 'aria-hidden': 'true' }), words);

  function build(stage) {
    rows = preset.lists.map((list, l) => cellRow(list, { label: T.list(l + 1) }));
    tree = heapTree(Math.max(3, preset.lists.length));
    out = cellRow(Array.from({ length: run.out.length }, () => T.blank), { label: T.out });
    opsEl = h('b', { class: 'ar__n' });
    sizeEl = h('b', { class: 'ar__n' });
    stage.replaceChildren(h('div', { class: 'fl' },
      ...rows.flatMap((row, l) => [h('p', { class: 'fl__legend' }, T.list(l + 1)), row.el]),
      h('p', { class: 'fl__legend' }, T.heap), h('div', { class: 'hp' }, tree.svg),
      h('p', { class: 'fl__legend' }, T.out), out.el,
      h('p', { class: 'fl__legend' }, key('now', T.zones.now), ' ', key('hit', T.zones.hit)),
      h('div', { class: 'ar__meters' },
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.ops), opsEl),
        h('p', { class: 'ar__meter' }, h('span', {}, T.meters.size), sizeEl))));
  }

  const stepper = createStepper(body, {
    label: 'Merging sorted lists with a heap of their fronts', unit: T.unit, count: run.steps.length, autoPlayMs: 1400, build,
    render(s) {
      const step = run.steps[s];
      rows.forEach((row, l) => {
        row.mark((p) => (step.kind === 'take' && step.list === l && step.at === p ? 'now' : p < step.used[l] ? 'dim' : p === step.inHeap[l] ? 'hit' : ''));
      });
      tree.set(step.heap, (i) => (i === 0 ? 'now' : ''));
      for (let j = 0; j < out.length; j++) out.value(j, step.out[j] ?? T.blank);
      out.mark((j) => (j < step.out.length ? 'done' : ''));
      opsEl.textContent = String(step.ops);
      sizeEl.textContent = String(step.heap.length);
    },
    caption(s) {
      const step = run.steps[s];
      const info = { ...step, k: preset.lists.length };
      return T[step.kind](info);
    }
  });

  function press() { buttons.forEach((button, k) => button.setAttribute('aria-pressed', String(T.presets[k] === preset))); }

  function change(next) {
    preset = next;
    run = kwayRun(preset.lists);
    press();
    build(stepper.stage);
    stepper.setCount(run.steps.length, 0);
  }
  press();
  return () => stepper.stop();
}
